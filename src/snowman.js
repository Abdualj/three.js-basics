import * as THREE from 'three';

// Procedural snowman from assignment 1.
// Built in arbitrary units; scaled to metres where it is placed.
export function createSnowman() {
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
