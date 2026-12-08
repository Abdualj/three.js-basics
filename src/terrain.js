import * as THREE from 'three';

// Placeholder snowy landscape, 1 unit = 1 metre.
// Replace it with a sculpted + textured Blender landscape by setting
// LANDSCAPE_URL in main.js.

const SIZE = 300;
const SEGMENTS = 256;

// Flat clearing in the middle, rolling hills and mountains further out.
function heightAt(x, z) {
  const r = Math.sqrt(x * x + z * z);
  const hills =
    Math.sin(x * 0.05) * Math.cos(z * 0.04) * 4 +
    Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.09) * 2;
  const bumps = Math.sin(x * 0.6) * Math.cos(z * 0.5) * 0.15;
  const mountains =
    (Math.sin(x * 0.02 + 2) * Math.cos(z * 0.025) * 0.5 + 0.8) * 35;

  return (
    bumps +
    THREE.MathUtils.smoothstep(r, 12, 45) * (hills + 4) +
    THREE.MathUtils.smoothstep(r, 70, 150) * mountains
  );
}

export function createTerrain(textureLoader) {
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  }
  geometry.computeVertexNormals();

  const repeat = SIZE / 4; // one texture tile = 4 m x 4 m
  const load = (file, srgb = false) => {
    const tex = textureLoader.load(`textures/${file}`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const material = new THREE.MeshStandardMaterial({
    map: load('snow_02_diff_1k.jpg', true),
    normalMap: load('snow_02_nor_gl_1k.jpg'),
    roughnessMap: load('snow_02_rough_1k.jpg'),
  });

  const terrain = new THREE.Mesh(geometry, material);
  terrain.name = 'terrain';
  terrain.receiveShadow = true;
  return terrain;
}
