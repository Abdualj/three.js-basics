import * as THREE from 'three';

// Own procedural camp props, modelled directly in metres.
// Small ones (snowball, mug, firewood, roasting stick) are grabbable in VR.

function shadows(group) {
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

// Simple wood grain painted on a canvas, so the props need no image files
function woodTexture(base = '#8a5a32', grain = '#5e3a1d', planks = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = grain;
  for (let i = 0; i < 40; i++) {
    const y = Math.random() * 256;
    ctx.globalAlpha = 0.15 + Math.random() * 0.3;
    ctx.lineWidth = 0.5 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + 6, 170, y - 6, 256, y + Math.random() * 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 3;
  for (let i = 1; i < planks; i++) {
    const y = (i / planks) * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSnowball(radius = 0.07) {
  const geometry = new THREE.IcosahedronGeometry(radius, 3);
  // Lumpy, hand-packed look
  const pos = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(1 + (Math.random() - 0.5) * 0.12);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  const ball = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({color: 0xf4f8ff, roughness: 0.95}),
  );
  return shadows(new THREE.Group().add(ball));
}

// Enamel camping mug: white with a blue rim, ~9 cm tall
export function createMug() {
  const group = new THREE.Group();
  const enamel = new THREE.MeshStandardMaterial({
    color: 0xf2f2ee,
    roughness: 0.25,
  });
  const rim = new THREE.MeshStandardMaterial({
    color: 0x1f4e8c,
    roughness: 0.3,
  });

  // Lathe profile: outer wall up, then inner wall down
  const points = [
    [0, 0],
    [0.04, 0],
    [0.042, 0.005],
    [0.042, 0.085],
    [0.044, 0.09],
    [0.039, 0.09],
    [0.038, 0.006],
    [0, 0.006],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(points, 32), enamel);
  body.material.side = THREE.DoubleSide;

  const lip = new THREE.Mesh(
    new THREE.TorusGeometry(0.0415, 0.003, 8, 32),
    rim,
  );
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.09;

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.025, 0.005, 8, 16, Math.PI),
    enamel,
  );
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.042, 0.048, 0);

  // Hot cocoa inside
  const cocoa = new THREE.Mesh(
    new THREE.CircleGeometry(0.038, 24),
    new THREE.MeshStandardMaterial({color: 0x4a2a17, roughness: 0.2}),
  );
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.y = 0.075;

  group.add(body, lip, handle, cocoa);
  return shadows(group);
}

// Split firewood log lying on its side
export function createFirewood(length = 0.4, radius = 0.05) {
  const bark = new THREE.MeshStandardMaterial({
    map: woodTexture('#4a3323', '#2a1c12'),
    roughness: 1,
  });
  const cut = new THREE.MeshStandardMaterial({color: 0xc9a06a, roughness: 0.9});
  // Cylinder material groups: 0 side, 1 top, 2 bottom
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.05, length, 10),
    [bark, cut, cut],
  );
  log.rotation.z = Math.PI / 2;
  return shadows(new THREE.Group().add(log));
}

// Stick with a marshmallow on the end, for the campfire
export function createRoastingStick() {
  const group = new THREE.Group();
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.009, 0.9, 6),
    new THREE.MeshStandardMaterial({color: 0x6b4a2b, roughness: 1}),
  );
  stick.rotation.z = Math.PI / 2;
  const marshmallow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.03, 16),
    new THREE.MeshStandardMaterial({color: 0xfff6e8, roughness: 0.8}),
  );
  marshmallow.rotation.z = Math.PI / 2;
  marshmallow.position.x = 0.42;
  group.add(stick, marshmallow);
  return shadows(group);
}

// Wooden crate used as a small table, 50 × 40 × 40 cm
export function createCrate() {
  const group = new THREE.Group();
  const planks = new THREE.MeshStandardMaterial({
    map: woodTexture('#9b6b3d', '#5e3a1d', 4),
    roughness: 0.9,
  });
  const frame = new THREE.MeshStandardMaterial({
    map: woodTexture('#6e4523', '#3f2511'),
    roughness: 0.9,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.4), planks);
  box.position.y = 0.2;
  group.add(box);

  // Corner posts
  const post = new THREE.BoxGeometry(0.04, 0.41, 0.04);
  for (const x of [-0.24, 0.24]) {
    for (const z of [-0.19, 0.19]) {
      const p = new THREE.Mesh(post, frame);
      p.position.set(x, 0.205, z);
      group.add(p);
    }
  }
  return shadows(group);
}

// Old wooden sled with curved metal runners
export function createSled() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({
    map: woodTexture('#a0522d', '#5a2c14'),
    roughness: 0.8,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: 0x2b2b2b,
    metalness: 0.8,
    roughness: 0.4,
  });

  // Runner: flat along the ground and curling up at the front
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, 0.01, 0),
    new THREE.Vector3(0.35, 0.01, 0),
    new THREE.Vector3(0.52, 0.06, 0),
    new THREE.Vector3(0.55, 0.16, 0),
    new THREE.Vector3(0.47, 0.2, 0),
  ]);
  const runnerGeo = new THREE.TubeGeometry(curve, 32, 0.01, 6);
  for (const z of [-0.17, 0.17]) {
    const runner = new THREE.Mesh(runnerGeo, metal);
    runner.position.z = z;
    group.add(runner);
  }

  // Legs between runners and deck
  const leg = new THREE.BoxGeometry(0.03, 0.1, 0.03);
  for (const x of [-0.4, 0, 0.3]) {
    for (const z of [-0.17, 0.17]) {
      const l = new THREE.Mesh(leg, wood);
      l.position.set(x, 0.06, z);
      group.add(l);
    }
  }

  // Deck slats
  const slat = new THREE.BoxGeometry(0.9, 0.02, 0.08);
  for (const z of [-0.15, -0.05, 0.05, 0.15]) {
    const s = new THREE.Mesh(slat, wood);
    s.position.set(-0.05, 0.12, z);
    group.add(s);
  }
  return shadows(group);
}
