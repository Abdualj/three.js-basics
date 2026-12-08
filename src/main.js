import './style.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {createTerrain} from './terrain.js';
import {createSnowman} from './snowman.js';

// 1 three.js unit = 1 metre.

// Set this to your own sculpted landscape (exported from Blender as .glb)
// e.g. 'models/landscape/landscape.glb'. null = procedural placeholder.
const LANDSCAPE_URL = null;

const HDR_URL = 'hdr/snowy_forest_path_01_1k.hdr';

// External CC0 models from Poly Haven (polyhaven.com).
// height = real-world height in metres the model is scaled to.
// sink = how many metres the model is pushed into the snow.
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
  },
  {
    name: 'Lantern',
    url: 'models/Lantern_01/Lantern_01_1k.gltf',
    height: 0.29,
    position: [0.9, -2.5],
    light: {color: 0xffb347, intensity: 1.5, y: 0.17},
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

const TREE_URL = 'models/fir_sapling/fir_sapling_1k.gltf';
const TREE_COUNT = 45;

let camera, scene, renderer, controls;
let landscape, campfireLight, flames, snowfall;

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
  container.appendChild(renderer.domElement);

  // Controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.6, 0);
  controls.enableDamping = true;
  controls.minDistance = 1.5;
  controls.maxDistance = 80;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.update();

  addLoadingScreen();
  loadEnvironment();
  addLights();
  addCampfire();
  addSnowfall();

  loadLandscape().then(() => {
    loadModels();
    loadTrees();
    placeSnowman();
  });

  window.addEventListener('resize', onWindowResize);
}

function addLoadingScreen() {
  const overlay = document.querySelector('#loading');
  const bar = overlay.querySelector('.bar');
  manager.onProgress = (url, loaded, total) => {
    bar.style.width = `${(loaded / total) * 100}%`;
  };
  manager.onLoad = () => {
    overlay.classList.add('hidden');
    showModelSizes();
  };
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
}

// Height of the landscape surface at (x, z), found with a downward ray,
// so it works for both the placeholder and a loaded .glb landscape.
function groundHeight(x, z) {
  raycaster.set(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
  const hit = raycaster.intersectObject(landscape, true)[0];
  return hit ? hit.point.y : 0;
}

// Scale an object so its height is `height` metres, rotate it and
// stand it on the landscape at (x, z).
function placeOnGround(object, {height, position, rotation, sink = 0}) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  object.scale.multiplyScalar(height / size.y);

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
  holder.position.set(x, groundHeight(x, z), z);
  scene.add(holder);

  object.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return holder;
}

function loadModels() {
  for (const def of MODELS) {
    gltfLoader.load(def.url, (gltf) => {
      const holder = placeOnGround(gltf.scene, def);
      recordSize(def.name, holder);

      if (def.light) {
        const {color, intensity, y} = def.light;
        const light = new THREE.PointLight(color, intensity, 6);
        light.position.y = y;
        holder.add(light);
      }
    });
  }
}

function loadTrees() {
  gltfLoader.load(TREE_URL, (gltf) => {
    const rng = mulberry32(7);
    for (let i = 0; i < TREE_COUNT; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = 8 + rng() * 30;
      const tree = gltf.scene.clone();
      const holder = placeOnGround(tree, {
        height: 1.2 + rng() * 2.3, // young firs 1.2 - 3.5 m
        position: [Math.cos(angle) * radius, Math.sin(angle) * radius],
        rotation: [0, rng() * Math.PI * 2, 0],
      });
      if (i === 0) recordSize('Fir sapling (example)', holder);
    }
  });
}

function placeSnowman() {
  const snowman = placeOnGround(createSnowman(), {
    height: 1.6,
    position: [-3, -3],
    rotation: [0, 0.7, 0],
  });
  recordSize('Snowman (procedural)', snowman);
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

  controls.update();
  renderer.render(scene, camera);
}
