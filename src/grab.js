import * as THREE from 'three';
import {XRControllerModelFactory} from 'three/addons/webxr/XRControllerModelFactory.js';

const GRAVITY = 9.81;
const HIGHLIGHT = new THREE.Color(0x335577);

// Grab and release objects.
// VR: point a controller at an object, hold trigger or grip to grab it,
//     let go to release. Releasing while moving the hand throws it.
// Desktop (no headset): left mouse drag picks an object up, mouse wheel
//     moves it nearer / further, releasing the button drops it.
// Released objects fall with gravity and land on the ground or on
// whatever surface is below them, then turn upright again.
export class GrabSystem {
  constructor({renderer, scene, camera, player, controls, surfaces}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.surfaces = surfaces; // static meshes objects can land on

    this.objects = []; // grabbable roots
    this.falling = new Map(); // object -> velocity
    this.raycaster = new THREE.Raycaster();

    this.controllers = [0, 1].map((i) => this.#setupController(i, player));

    this.mouse = new THREE.Vector2();
    this.desktop = null; // {object, distance, offset, velocity, last}
    this.hovered = new Set();
    this.#setupDesktop();
  }

  // Register an object (a Group in world space) as grabbable
  add(object) {
    object.userData.grabbable = true;
    object.userData.spawn = {
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
    };
    // Own material copies so hover highlight only affects this object
    object.traverse((obj) => {
      if (obj.isMesh) {
        obj.material = Array.isArray(obj.material)
          ? obj.material.map((m) => m.clone())
          : obj.material.clone();
        for (const m of [obj.material].flat()) {
          if (m.emissive) m.userData.baseEmissive = m.emissive.clone();
        }
      }
    });
    this.objects.push(object);
  }

  resetAll() {
    for (const object of this.objects) {
      if (this.#holder(object) || this.desktop?.object === object) continue;
      this.falling.delete(object);
      this.scene.attach(object);
      object.position.copy(object.userData.spawn.position);
      object.quaternion.copy(object.userData.spawn.quaternion);
    }
  }

  // ---------- VR controllers ----------

  #setupController(index, player) {
    const controller = this.renderer.xr.getController(index);
    const grip = this.renderer.xr.getControllerGrip(index);
    grip.add(new XRControllerModelFactory().createControllerModel(grip));

    // Pointer ray
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -1),
      ]),
      new THREE.LineBasicMaterial({color: 0xffffff}),
    );
    line.scale.z = 5;
    controller.add(line);

    const state = {
      controller,
      line,
      held: null,
      hovered: null,
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      first: true,
    };

    const grab = () => this.#controllerGrab(state);
    const release = () => this.#controllerRelease(state);
    controller.addEventListener('selectstart', grab);
    controller.addEventListener('squeezestart', grab);
    controller.addEventListener('selectend', release);
    controller.addEventListener('squeezeend', release);
    controller.addEventListener('connected', (e) => {
      line.visible = e.data.targetRayMode !== 'gaze';
    });

    player.add(controller, grip);
    return state;
  }

  #controllerGrab(state) {
    if (state.held || !state.hovered) return;
    const object = state.hovered;
    // Taking it from the other hand
    for (const other of this.controllers) {
      if (other.held === object) other.held = null;
    }
    this.falling.delete(object);
    state.controller.attach(object); // keeps world transform
    state.held = object;
  }

  #controllerRelease(state) {
    if (!state.held) return;
    const object = state.held;
    state.held = null;
    this.#drop(object, state.velocity);
  }

  #controllerRay(controller) {
    const matrix = new THREE.Matrix4().extractRotation(controller.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(matrix);
  }

  #updateControllers(delta) {
    for (const state of this.controllers) {
      const {controller, line} = state;

      // Hand velocity, used for throwing
      const current = new THREE.Vector3().setFromMatrixPosition(
        controller.matrixWorld,
      );
      if (!state.first && delta > 0) {
        const v = current.clone().sub(state.position).divideScalar(delta);
        state.velocity.lerp(v, 0.5);
      }
      state.position.copy(current);
      state.first = false;

      if (state.held) {
        state.hovered = null;
        line.scale.z = 0.2;
        continue;
      }
      this.#controllerRay(controller);
      const hit = this.#pick();
      state.hovered = hit?.object ?? null;
      line.scale.z = hit ? hit.distance : 5;
    }
  }

  // ---------- Desktop mouse ----------

  #setupDesktop() {
    const el = this.renderer.domElement;
    const setMouse = (e) => {
      this.mouse.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1,
      );
    };

    el.addEventListener('pointermove', setMouse);

    // Capture phase so we run before OrbitControls starts rotating
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 || this.renderer.xr.isPresenting) return;
        setMouse(e);
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const hit = this.#pick();
        if (!hit || this.#holder(hit.object)) return;

        const object = hit.object;
        this.falling.delete(object);
        this.desktop = {
          object,
          distance: hit.distance,
          offset: object.position.clone().sub(hit.point),
          velocity: new THREE.Vector3(),
          last: object.position.clone(),
        };
        this.controls.enabled = false;
        el.style.cursor = 'grabbing';
      },
      {capture: true},
    );

    window.addEventListener('pointerup', () => {
      if (!this.desktop) return;
      const {object, velocity} = this.desktop;
      this.desktop = null;
      this.controls.enabled = true;
      el.style.cursor = '';
      this.#drop(object, velocity);
    });

    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.desktop) return;
        e.preventDefault();
        this.desktop.distance = THREE.MathUtils.clamp(
          this.desktop.distance - e.deltaY * 0.005,
          0.5,
          20,
        );
      },
      {passive: false},
    );

    window.addEventListener('keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') this.resetAll();
    });
  }

  #updateDesktop(delta) {
    if (this.renderer.xr.isPresenting) return;
    this.raycaster.setFromCamera(this.mouse, this.camera);

    if (!this.desktop) {
      const hit = this.#pick();
      this.renderer.domElement.style.cursor = hit ? 'grab' : '';
      return {hovered: hit?.object};
    }

    const d = this.desktop;
    const target = this.raycaster.ray
      .at(d.distance, new THREE.Vector3())
      .add(d.offset);
    d.object.position.lerp(target, 1 - Math.exp(-20 * delta));
    if (delta > 0) {
      const v = d.object.position.clone().sub(d.last).divideScalar(delta);
      d.velocity.lerp(v, 0.5);
    }
    d.last.copy(d.object.position);
    return {hovered: d.object};
  }

  // ---------- Release and falling ----------

  #drop(object, velocity) {
    this.scene.attach(object); // back to the scene, same world transform
    // Clamp so a jittery release does not launch things into orbit
    const v = velocity.clone().clampLength(0, 12);
    this.falling.set(object, v);
  }

  #updateFalling(delta) {
    const step = Math.min(delta, 1 / 30);
    for (const [object, velocity] of this.falling) {
      velocity.y -= GRAVITY * step;

      // Turn back upright while falling, keeping the heading
      const yaw = new THREE.Euler().setFromQuaternion(
        object.quaternion,
        'YXZ',
      ).y;
      const upright = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw,
      );
      object.quaternion.slerp(upright, 1 - Math.exp(-6 * step));

      const before = this.#bottom(object);
      object.position.addScaledVector(velocity, step);
      const after = this.#bottom(object);

      // Find the surface below, starting just above the old bottom
      this.raycaster.set(
        new THREE.Vector3(object.position.x, before + 0.05, object.position.z),
        new THREE.Vector3(0, -1, 0),
      );
      const targets = this.surfaces.concat(
        this.objects.filter(
          (o) =>
            o !== object &&
            !this.falling.has(o) &&
            !this.#holder(o) &&
            this.desktop?.object !== o,
        ),
      );
      const hit = this.raycaster.intersectObjects(targets, true)[0];

      if (hit && hit.point.y >= after) {
        object.quaternion.copy(upright);
        object.position.y += hit.point.y - this.#bottom(object);
        this.falling.delete(object);
      } else if (object.position.y < -20) {
        this.falling.delete(object);
        object.position.copy(object.userData.spawn.position);
        object.quaternion.copy(object.userData.spawn.quaternion);
      }
    }
  }

  #bottom(object) {
    object.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(object).min.y;
  }

  // ---------- Helpers ----------

  // Nearest grabbable along the current raycaster ray
  #pick() {
    const hit = this.raycaster.intersectObjects(this.objects, true)[0];
    if (!hit) return null;
    let object = hit.object;
    while (object && !object.userData.grabbable) object = object.parent;
    return object ? {object, distance: hit.distance, point: hit.point} : null;
  }

  // Controller currently holding this object, if any
  #holder(object) {
    return this.controllers.find((s) => s.held === object) ?? null;
  }

  #setHighlight(hovered) {
    for (const object of this.objects) {
      const on = hovered.has(object);
      if (on === this.hovered.has(object)) continue;
      object.traverse((obj) => {
        if (!obj.isMesh) return;
        for (const m of [obj.material].flat()) {
          if (m.emissive) {
            m.emissive.copy(on ? HIGHLIGHT : m.userData.baseEmissive);
          }
        }
      });
    }
    this.hovered = hovered;
  }

  update(delta) {
    const hovered = new Set();
    if (this.renderer.xr.isPresenting) {
      this.#updateControllers(delta);
      for (const s of this.controllers) {
        if (s.hovered) hovered.add(s.hovered);
        if (s.held) hovered.add(s.held);
      }
    } else {
      const result = this.#updateDesktop(delta);
      if (result?.hovered) hovered.add(result.hovered);
    }
    this.#updateFalling(delta);
    this.#setHighlight(hovered);
  }
}
