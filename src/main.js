import './style.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {VRButton} from 'three/addons/webxr/VRButton.js';
import {createTerrain} from './terrain.js';
import {createSnowman} from './snowman.js';
import {
  createSnowball,
  createMug,
  createFirewood,
  createRoastingStick,
  createCrate,
  createSled,
} from './props.js';
import {GrabSystem} from './grab.js';

// 1 three.js unit = 1 metre.

// Set this to your own sculpted landscape (exported from Blender as .glb)
// e.g. 'models/landscape/landscape.glb'. null = procedural placeholder.
const LANDSCAPE_URL = null;

const HDR_URL = 'hdr/snowy_forest_path_01_1k.hdr';

// External CC0 models from Poly Haven (polyhaven.com).
// height = real-world height in metres the model is scaled to.
// sink = how many metres the model is pushed into the snow.
// grabbable = can be picked up in VR / with the mouse.
const MODELS = [
  {
    name: 'Stone fire pit',
    url: 'models/stone_fire_pit/stone_fire_pit_1k.gltf',
    height: 0.4,
    position: [0, 0],
    sink: 0.05,
  },
  {
    name: 'Painted wooden bench',
    url: 'models/painted_wooden_bench/painted_wooden_bench_1k.gltf',
    height: 0.89,
    position: [0, -2.4],
  },
  {
    name: 'Fallen log',
    url: 'models/dead_tree_trunk/dead_tree_trunk_1k.gltf',
    height: 0.29,
    position: [-2.2, 1],
    rotation: [0, 1.2, 0],
    sink: 0.03,
  },
  {
    name: 'Tree stump',
    url: 'models/tree_stump_01/tree_stump_01_1k.gltf',
    height: 0.57,
    position: [2.6, 1],
    sink: 0.12,
  },
  {
    name: 'Wooden axe',
    url: 'models/wooden_axe/wooden_axe_1k.gltf',
    height: 0.63,
    position: [2, 2],
    rotation: [0, 0.8, Math.PI / 2],
    grabbable: true,
  },
  {
    name: 'Lantern',
    url: 'models/Lantern_01/Lantern_01_1k.gltf',
    height: 0.29,
    position: [0.9, -2.5],
    light: {color: 0xffb347, intensity: 1.5, y: 0.17},
    grabbable: true,
  },
  {
    name: 'Boulder',
    url: 'models/boulder_01/boulder_01_1k.gltf',
    height: 1.0,
    position: [5, -5],
    rotation: [0, 0.5, 0],
    sink: 0.1,
  },
];

// Own procedural models (src/props.js). Static ones are placed first so
// the grabbable ones can stand on top of them (e.g. the mug on the crate).
const PROPS = [
  {name: 'Wooden crate', create: createCrate, position: [0.7, 1.5]},
  {
    name: 'Sled',
    create: createSled,
    position: [3.2, -1.6],
    rotation: [0, -0.6, 0],
  },
  {
    name: 'Enamel mug',
    create: createMug,
    position: [0.8, 1.45],
    grabbable: true,
  },
  {
    name: 'Roasting stick',
    create: createRoastingStick,
    position: [0.6, 1.6],
    rotation: [0, 0.3, 0],
    grabbable: true,
  },
  ...[
    [-0.7, 1.6],
    [-0.55, 1.75],
    [-0.8, 1.85],
  ].map((position) => ({
    name: 'Snowball',
    create: () => createSnowball(),
    position,
    grabbable: true,
  })),
  ...[
    [-0.9, 0.3, 0.2],
    [-0.95, 0.5, -0.1],
    [-0.75, 0.15, 1.3],
  ].map(([x, z, yaw]) => ({
    name: 'Firewood',
    create: () => createFirewood(),
    position: [x, z],
    rotation: [0, yaw, 0],
    grabbable: true,
  })),
];

// Where you stand when entering VR: just behind the crate, facing the fire
const VR_START = new THREE.Vector3(0, 0, 2.4);

const TREE_URL = 'models/fir_sapling/fir_sapling_1k.gltf';
const TREE_COUNT = 45;

let camera, scene, renderer, controls, player, grab;
let landscape, campfireLight, flames, snowfall;

// Everything grabbed objects can land on: landscape + static models
const surfaces = [];

const timer = new THREE.Timer();
const raycaster = new THREE.Raycaster();
const measured = [];

const manager = new THREE.LoadingManager();
const gltfLoader = new GLTFLoader(manager);
const textureLoader = new THREE.TextureLoader(manager);
const hdrLoader = new HDRLoader(manager);

init();

function init() {
  const container = document.querySelector('#app');

  // Scene
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc9d3de, 40, 220);

  // Camera
  camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );
  camera.position.set(6, 2.5, 8);

  // Player rig: moved to VR_START in VR, controllers are added to it too
  player = new THREE.Group();
  player.add(camera);
  scene.add(player);

  // Helpers: axes are 1 m long so they act as a scale reference
  scene.add(new THREE.AxesHelper(1));

  // Renderer
  renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setAnimationLoop(animate);
  renderer.xr.enabled = true;
  container.appendChild(renderer.domElement);
  document.body.appendChild(VRButton.createButton(renderer));

  // Controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.6, 0);
  controls.enableDamping = true;
  controls.minDistance = 1.5;
  controls.maxDistance = 80;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.update();

  grab = new GrabSystem({
    renderer,
    scene,
    camera,
    player,
    controls,
    surfaces,
  });
  setupXRSession();

  addLoadingScreen();
  loadEnvironment();
  addLights();
  addCampfire();
  addSnowfall();

  buildWorld();

  window.addEventListener('resize', onWindowResize);
}

function addLoadingScreen() {
  const overlay = document.querySelector('#loading');
  const bar = overlay.querySelector('.bar');
  manager.onProgress = (url, loaded, total) => {
    bar.style.width = `${(loaded / total) * 100}%`;
  };
  manager.onLoad = () => overlay.classList.add('hidden');
  manager.onError = (url) => console.error('Failed to load', url);
}

// Environment map: HDR image used as background and as image based
// lighting for all PBR materials (reflections on the lantern etc.)
function loadEnvironment() {
  hdrLoader.load(HDR_URL, (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = texture;
    scene.environment = texture;
    scene.environmentIntensity = 0.8;
  });
}

function addLights() {
  // Low winter sun, roughly matching the HDR
  const sun = new THREE.DirectionalLight(0xfff1dd, 1.5);
  sun.position.set(-20, 25, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -25;
  sun.shadow.camera.right = 25;
  sun.shadow.camera.top = 25;
  sun.shadow.camera.bottom = -25;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
}

async function loadLandscape() {
  if (LANDSCAPE_URL) {
    const gltf = await gltfLoader.loadAsync(LANDSCAPE_URL);
    landscape = gltf.scene;
    landscape.traverse((obj) => {
      if (obj.isMesh) obj.receiveShadow = true;
    });
  } else {
    landscape = createTerrain(textureLoader);
  }
  scene.add(landscape);
  landscape.updateMatrixWorld(true);
  surfaces.push(landscape);
}

async function buildWorld() {
  // Start every download at once, place them in order afterwards
  const landscapeReady = loadLandscape();
  const gltfs = MODELS.map((def) => gltfLoader.loadAsync(def.url));
  const tree = gltfLoader.loadAsync(TREE_URL);
  await landscapeReady;

  const statics = MODELS.filter((def) => !def.grabbable);
  const grabbables = MODELS.filter((def) => def.grabbable);
  const loaded = new Map(
    MODELS.map((def, i) => [def, gltfs[i].then((g) => g.scene)]),
  );

  // 1. Static models become surfaces
  for (const def of statics) {
    addObject(def, await loaded.get(def));
  }
  placeSnowman();
  for (const def of PROPS.filter((p) => !p.grabbable)) {
    addObject(def, def.create());
  }

  // 2. Grabbable ones are placed on top of whatever is below them
  for (const def of PROPS.filter((p) => p.grabbable)) {
    addObject(def, def.create());
  }
  for (const def of grabbables) {
    addObject(def, await loaded.get(def));
  }

  placeTrees((await tree).scene);
  showModelSizes();
}

function addObject(def, object) {
  const holder = placeOnGround(object, def);
  recordSize(def.name, holder);

  if (def.light) {
    const {color, intensity, y} = def.light;
    const light = new THREE.PointLight(color, intensity, 6);
    light.position.y = y;
    holder.add(light);
  }

  if (def.grabbable) grab.add(holder);
  else surfaces.push(holder);
}

// VR: stand at VR_START, OrbitControls off. Desktop view restored after.
function setupXRSession() {
  const saved = {position: new THREE.Vector3(), target: new THREE.Vector3()};
  renderer.xr.addEventListener('sessionstart', () => {
    saved.position.copy(camera.position);
    saved.target.copy(controls.target);
    controls.enabled = false;
    player.position.set(
      VR_START.x,
      groundHeight(VR_START.x, VR_START.z),
      VR_START.z,
    );
  });
  renderer.xr.addEventListener('sessionend', () => {
    player.position.set(0, 0, 0);
    camera.position.copy(saved.position);
    controls.target.copy(saved.target);
    controls.enabled = true;
    controls.update();
  });
}

// Height of the highest surface at (x, z) found with a downward ray, so it
// works for the placeholder, a loaded .glb landscape and props on props.
function groundHeight(x, z, targets = surfaces) {
  raycaster.set(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
  const hit = raycaster.intersectObjects(targets, true)[0];
  return hit ? hit.point.y : 0;
}

// Scale an object so its height is `height` metres, rotate it and
// stand it on the landscape at (x, z).
function placeOnGround(
  object,
  {height, position, rotation, sink = 0, targets = surfaces},
) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  if (height) object.scale.multiplyScalar(height / size.y);

  const rotator = new THREE.Group();
  rotator.add(object);
  if (rotation) rotator.rotation.set(...rotation);
  rotator.updateMatrixWorld(true);

  // Move so the lowest point touches the ground
  const rotatedBox = new THREE.Box3().setFromObject(rotator);
  rotator.position.y = -rotatedBox.min.y - sink;

  const holder = new THREE.Group();
  holder.add(rotator);
  const [x, z] = position;
  holder.position.set(x, groundHeight(x, z, targets), z);
  scene.add(holder);

  object.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return holder;
}

function placeTrees(model) {
  const rng = mulberry32(7);
  for (let i = 0; i < TREE_COUNT; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = 8 + rng() * 30;
    const holder = placeOnGround(model.clone(), {
      height: 1.2 + rng() * 2.3, // young firs 1.2 - 3.5 m
      position: [Math.cos(angle) * radius, Math.sin(angle) * radius],
      rotation: [0, rng() * Math.PI * 2, 0],
      // Only the landscape, so trees are never stacked on props
      targets: [landscape],
    });
    if (i === 0) recordSize('Fir sapling (example)', holder);
  }
}

function placeSnowman() {
  const snowman = placeOnGround(createSnowman(), {
    height: 1.6,
    position: [-3, -3],
    rotation: [0, 0.7, 0],
  });
  recordSize('Snowman (procedural)', snowman);
  surfaces.push(snowman);
}

function addCampfire() {
  flames = new THREE.Group();
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff7a1a,
    transparent: true,
    opacity: 0.85,
  });
  const coreMat = new THREE.MeshBasicMaterial({color: 0xffd36b});
  for (let i = 0; i < 5; i++) {
    const h = 0.35 + Math.random() * 0.25;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, h, 8),
      i === 0 ? coreMat : flameMat,
    );
    const a = (i / 5) * Math.PI * 2;
    flame.position.set(Math.cos(a) * 0.12, h / 2 + 0.1, Math.sin(a) * 0.12);
    flames.add(flame);
  }
  scene.add(flames);

  campfireLight = new THREE.PointLight(0xff8a2a, 6, 12, 1.5);
  campfireLight.position.set(0, 0.6, 0);
  campfireLight.castShadow = true;
  scene.add(campfireLight);
}

function addSnowfall() {
  const count = 3000;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = THREE.MathUtils.randFloatSpread(60);
    positions[i * 3 + 1] = Math.random() * 25;
    positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(60);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  snowfall = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({color: 0xffffff, size: 0.05}),
  );
  scene.add(snowfall);
}

function recordSize(name, object) {
  const size = new THREE.Box3()
    .setFromObject(object)
    .getSize(new THREE.Vector3());
  measured.push({
    name,
    'width (m)': +size.x.toFixed(2),
    'height (m)': +size.y.toFixed(2),
    'depth (m)': +size.z.toFixed(2),
  });
}

// Lists measured model sizes in metres (metric scale check)
function showModelSizes() {
  console.table(measured);
  const list = document.querySelector('#info ul');
  list.innerHTML = measured
    .map(
      (m) =>
        `<li>${m.name}: ${m['width (m)']} × ${m['height (m)']} × ` +
        `${m['depth (m)']} m</li>`,
    )
    .join('');
}

// Small seeded random generator so the forest looks the same every load
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate(timestamp) {
  timer.update(timestamp);
  const delta = timer.getDelta();
  const time = timer.getElapsed();

  // Flickering campfire
  campfireLight.intensity = 5 + Math.sin(time * 13) * 0.8 + Math.random();
  flames.children.forEach((flame, i) => {
    flame.scale.y = 1 + Math.sin(time * 9 + i * 1.7) * 0.2;
  });

  // Falling snow
  const pos = snowfall.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i) - delta * 1.0;
    if (y < 0) y += 25;
    pos.setY(i, y);
  }
  pos.needsUpdate = true;

  grab.update(delta);
  if (!renderer.xr.isPresenting) controls.update();
  renderer.render(scene, camera);
}
