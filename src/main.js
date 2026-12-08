import './style.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

let camera, scene, renderer, controls;
let snowman, pointLight, snowfall;

const timer = new THREE.Timer();

init();

function init() {
  const container = document.querySelector('#app');

  // Scene
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b2a41);
  scene.fog = new THREE.Fog(0x1b2a41, 15, 40);

  // Camera
  camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    100,
  );
  camera.position.set(6, 5, 9);

  // Helpers
  const axesHelper = new THREE.AxesHelper(3);
  scene.add(axesHelper);

  // Lights
  addLights();

  // Objects
  addGround();
  snowman = createSnowman();
  scene.add(snowman);
  addSnowfall();

  // Renderer
  renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setAnimationLoop(animate);
  container.appendChild(renderer.domElement);

  // Controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.5, 0);
  controls.enableDamping = true;
  controls.minDistance = 4;
  controls.maxDistance = 25;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.update();

  window.addEventListener('resize', onWindowResize);
}

function addLights() {
  // Soft sky / ground fill
  const hemiLight = new THREE.HemisphereLight(0xbcd7ff, 0x2a3442, 0.6);
  scene.add(hemiLight);

  // Moonlight casting shadows
  const dirLight = new THREE.DirectionalLight(0xdfe9ff, 1.5);
  dirLight.position.set(5, 10, 4);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.left = -8;
  dirLight.shadow.camera.right = 8;
  dirLight.shadow.camera.top = 8;
  dirLight.shadow.camera.bottom = -8;
  scene.add(dirLight);

  // Warm glow that circles the snowman
  pointLight = new THREE.PointLight(0xff9a3c, 15, 10);
  pointLight.castShadow = true;
  pointLight.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 8),
      new THREE.MeshBasicMaterial({color: 0xff9a3c}),
    ),
  );
  scene.add(pointLight);

  // Spotlight from the front
  const spotLight = new THREE.SpotLight(0xffffff, 40, 20, Math.PI / 8, 0.5);
  spotLight.position.set(-4, 7, 6);
  spotLight.target.position.set(0, 1.5, 0);
  spotLight.castShadow = true;
  scene.add(spotLight, spotLight.target);
}

function addGround() {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(20, 64),
    new THREE.MeshLambertMaterial({color: 0xf2f6fa}),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
}

function createSnowman() {
  const group = new THREE.Group();

  const snow = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
  });
  const coal = new THREE.MeshPhongMaterial({color: 0x111111, shininess: 80});
  const carrot = new THREE.MeshPhongMaterial({color: 0xff7a1a});
  const scarfMat = new THREE.MeshLambertMaterial({color: 0xc0262d});
  const hatMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.4,
    metalness: 0.2,
  });
  const wood = new THREE.MeshLambertMaterial({color: 0x5b3a1e});

  // Body: three spheres
  const sizes = [
    {r: 1.0, y: 1.0},
    {r: 0.72, y: 2.45},
    {r: 0.5, y: 3.5},
  ];
  for (const {r, y} of sizes) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), snow);
    ball.position.y = y;
    group.add(ball);
  }

  // Eyes
  const eyeGeo = new THREE.SphereGeometry(0.06, 12, 8);
  for (const x of [-0.17, 0.17]) {
    const eye = new THREE.Mesh(eyeGeo, coal);
    eye.position.set(x, 3.62, 0.44);
    group.add(eye);
  }

  // Carrot nose: cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 16), carrot);
  nose.position.set(0, 3.5, 0.7);
  nose.rotation.x = Math.PI / 2;
  group.add(nose);

  // Buttons
  const buttonGeo = new THREE.SphereGeometry(0.07, 12, 8);
  for (const y of [2.25, 2.5, 2.75]) {
    const button = new THREE.Mesh(buttonGeo, coal);
    const z = Math.sqrt(0.72 ** 2 - (y - 2.45) ** 2);
    button.position.set(0, y, z);
    group.add(button);
  }

  // Scarf: torus
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.1, 12, 32),
    scarfMat,
  );
  scarf.position.y = 3.08;
  scarf.rotation.x = Math.PI / 2;
  group.add(scarf);

  // Top hat: cylinders
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, 0.06, 32),
    hatMat,
  );
  brim.position.y = 3.92;
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.6, 32),
    hatMat,
  );
  crown.position.y = 4.22;
  group.add(brim, crown);

  // Stick arms: thin cylinders
  const armGeo = new THREE.CylinderGeometry(0.03, 0.04, 1.4, 8);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, wood);
    arm.position.set(side * 1.25, 2.75, 0);
    arm.rotation.z = side * -1.0;
    group.add(arm);
  }

  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return group;
}

function addSnowfall() {
  const count = 1500;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = THREE.MathUtils.randFloatSpread(30);
    positions[i * 3 + 1] = Math.random() * 15;
    positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(30);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  snowfall = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({color: 0xffffff, size: 0.06}),
  );
  scene.add(snowfall);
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

  // Orbit the warm light around the snowman
  pointLight.position.set(
    Math.cos(time * 0.8) * 3,
    2 + Math.sin(time * 1.6) * 0.5,
    Math.sin(time * 0.8) * 3,
  );

  // Gentle wobble
  snowman.rotation.y = Math.sin(time * 0.5) * 0.15;

  // Falling snow
  const pos = snowfall.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i) - delta * 1.2;
    if (y < 0) y += 15;
    pos.setY(i, y);
  }
  pos.needsUpdate = true;

  controls.update();
  renderer.render(scene, camera);
}
