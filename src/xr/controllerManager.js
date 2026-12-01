import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

const DEFAULT_RAY_LENGTH = 6.5;

/**
 * Manages dual Meta Quest 3 WebXR controllers, optional hand tracking,
 * raycasting, laser pointers, 6DoF grabbing, spawning, and gamepad thumbsticks.
 */
export function createControllerManager({
  renderer,
  scene,
  interactiveObjects,
  vrConsole,
}) {
  const controllerModelFactory = new XRControllerModelFactory();
  let handModelFactory = null;
  try {
    handModelFactory = new XRHandModelFactory();
  } catch {
    handModelFactory = null;
  }

  const raycaster = new THREE.Raycaster();
  const tempMatrix = new THREE.Matrix4();
  const tempOrigin = new THREE.Vector3();
  const tempDir = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();

  const slots = [];

  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    controller.name = `XRController-${i}`;
    scene.add(controller);

    const grip = renderer.xr.getControllerGrip(i);
    grip.name = `XRControllerGrip-${i}`;

    // Fallback subtle controller pointer ring in case GLB profile is unavailable
    const fallbackNode = createFallbackGripMesh();
    grip.add(fallbackNode);

    try {
      const model = controllerModelFactory.createControllerModel(grip);
      grip.add(model);
    } catch {
      // Fallback mesh remains visible
    }
    scene.add(grip);

    // Optional hand tracking (gracefully ignored if unavailable)
    let hand = null;
    if (handModelFactory && typeof renderer.xr.getHand === 'function') {
      try {
        hand = renderer.xr.getHand(i);
        hand.add(handModelFactory.createHandModel(hand, 'mesh'));
        scene.add(hand);
      } catch {
        hand = null;
      }
    }

    // Laser pointer ray line + hit reticle
    const rayLine = createLaserLine();
    rayLine.visible = false;
    controller.add(rayLine);

    const reticle = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff })
    );
    reticle.visible = false;
    scene.add(reticle);

    const slot = {
      id: `controller-${i}`,
      index: i,
      controller,
      grip,
      hand,
      rayLine,
      reticle,
      fallbackNode,
      inputSource: null,
      connected: false,
      hoveredObject: null,
      hoveredConsoleBtn: null,
      prevButton4: false,
      prevButton5: false,
    };

    controller.addEventListener('connected', (event) => {
      slot.connected = true;
      slot.inputSource = event.data;
      slot.rayLine.visible = true;
      // Hide fallback box once a real XR input source connects
      if (event.data?.profiles?.length) {
        slot.fallbackNode.visible = false;
      }
    });

    controller.addEventListener('disconnected', () => {
      slot.connected = false;
      slot.inputSource = null;
      slot.rayLine.visible = false;
      slot.reticle.visible = false;
      slot.hoveredObject = null;
      slot.hoveredConsoleBtn = null;
      interactiveObjects.clearAllHovers(slot.id);
      interactiveObjects.releaseByController(slot.id);
    });

    controller.addEventListener('selectstart', () => handleSelectStart(slot));
    controller.addEventListener('squeezestart', () => handleSqueezeStart(slot));
    controller.addEventListener('squeezeend', () => handleSqueezeEnd(slot));

    slots.push(slot);
  }

  function triggerHaptics(slot, intensity = 0.35, durationMs = 35) {
    const actuator = slot.inputSource?.gamepad?.hapticActuators?.[0];
    if (actuator && typeof actuator.pulse === 'function') {
      try {
        actuator.pulse(intensity, durationMs);
      } catch {
        // Ignore unsupported haptic errors
      }
    }
  }

  function updateRayForSlot(slot) {
    tempMatrix.identity().extractRotation(slot.controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(slot.controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix).normalize();

    const objectHits = raycaster.intersectObjects(interactiveObjects.getObjects(), false);
    const consoleHits = vrConsole ? raycaster.intersectObjects(vrConsole.getButtons(), false) : [];

    const firstObjHit = objectHits[0] || null;
    const firstBtnHit = consoleHits[0] || null;

    let chosenHit = null;
    let hitType = null;

    if (firstObjHit && firstBtnHit) {
      if (firstBtnHit.distance <= firstObjHit.distance) {
        chosenHit = firstBtnHit;
        hitType = 'console';
      } else {
        chosenHit = firstObjHit;
        hitType = 'object';
      }
    } else if (firstBtnHit) {
      chosenHit = firstBtnHit;
      hitType = 'console';
    } else if (firstObjHit) {
      chosenHit = firstObjHit;
      hitType = 'object';
    }

    interactiveObjects.clearAllHovers(slot.id);
    slot.hoveredObject = null;
    slot.hoveredConsoleBtn = null;

    if (chosenHit && hitType === 'object') {
      slot.hoveredObject = chosenHit.object;
      interactiveObjects.setHovered(chosenHit.object, slot.id, true);
    } else if (chosenHit && hitType === 'console') {
      slot.hoveredConsoleBtn = chosenHit.object;
    }

    // Adjust laser length & reticle
    const dist = chosenHit ? Math.min(chosenHit.distance, DEFAULT_RAY_LENGTH) : DEFAULT_RAY_LENGTH;
    slot.rayLine.scale.z = dist;

    if (chosenHit) {
      slot.reticle.visible = true;
      slot.reticle.position.copy(chosenHit.point);
      const activeColor = hitType === 'console' ? 0x36f5a3 : 0xffffff;
      slot.rayLine.material.color.setHex(activeColor);
      slot.reticle.material.color.setHex(activeColor);
    } else {
      slot.reticle.visible = false;
      slot.rayLine.material.color.setHex(0x00e5ff);
    }
  }

  function handleSelectStart(slot) {
    updateRayForSlot(slot);

    if (slot.hoveredConsoleBtn) {
      const actionId = slot.hoveredConsoleBtn.userData.actionId;
      vrConsole.triggerButton(actionId);
      triggerHaptics(slot, 0.45, 45);
      return;
    }

    if (slot.hoveredObject) {
      const currentSelected = interactiveObjects.getSelected();
      if (currentSelected === slot.hoveredObject) {
        // Second trigger on selected object cycles its color immediately
        interactiveObjects.cycleColor(slot.hoveredObject);
      } else {
        interactiveObjects.selectObject(slot.hoveredObject);
      }
      triggerHaptics(slot, 0.35, 35);
    } else {
      interactiveObjects.selectObject(null);
    }
  }

  function spawnInFrontOfController(slot) {
    tempMatrix.identity().extractRotation(slot.controller.matrixWorld);
    tempOrigin.setFromMatrixPosition(slot.controller.matrixWorld);
    tempDir.set(0, 0, -1).applyMatrix4(tempMatrix).normalize();
    tempOrigin.addScaledVector(tempDir, 1.15);
    slot.controller.getWorldQuaternion(tempQuat);

    interactiveObjects.spawnObject(tempOrigin, tempQuat);
    triggerHaptics(slot, 0.45, 45);
  }

  function handleSqueezeStart(slot) {
    updateRayForSlot(slot);

    if (slot.hoveredObject) {
      interactiveObjects.grabObject(slot.hoveredObject, slot.controller, slot.id);
      slot.rayLine.material.color.setHex(0xb84dff);
      triggerHaptics(slot, 0.5, 50);
    } else {
      spawnInFrontOfController(slot);
    }
  }

  function handleSqueezeEnd(slot) {
    const released = interactiveObjects.releaseByController(slot.id);
    if (released) {
      triggerHaptics(slot, 0.25, 25);
    }
  }

  function pollGamepad(slot, delta) {
    const gp = slot.inputSource?.gamepad;
    if (!gp) return;

    // Thumbstick axes: [2] = X (yaw rotate), [3] = Y (push/pull distance)
    const stickX = gp.axes?.[2] ?? 0;
    const stickY = gp.axes?.[3] ?? 0;
    const deadzone = 0.18;

    const yawDelta = Math.abs(stickX) > deadzone ? stickX * delta * 2.4 : 0;
    const pushDelta = Math.abs(stickY) > deadzone ? -stickY * delta * 2.0 : 0;

    if (yawDelta !== 0 || pushDelta !== 0) {
      tempOrigin.setFromMatrixPosition(slot.controller.matrixWorld);
      interactiveObjects.manipulateActive(pushDelta, yawDelta, tempOrigin);
    }

    // Button 4 (A / X): Cycle Color
    const btn4Pressed = Boolean(gp.buttons?.[4]?.pressed);
    if (btn4Pressed && !slot.prevButton4) {
      const target = slot.hoveredObject || interactiveObjects.getSelected();
      if (target) {
        interactiveObjects.cycleColor(target);
        triggerHaptics(slot, 0.35, 35);
      }
    }
    slot.prevButton4 = btn4Pressed;

    // Button 5 (B / Y): Spawn New Object
    const btn5Pressed = Boolean(gp.buttons?.[5]?.pressed);
    if (btn5Pressed && !slot.prevButton5) {
      spawnInFrontOfController(slot);
    }
    slot.prevButton5 = btn5Pressed;
  }

  function update(delta) {
    let anyConsoleBtnHovered = null;

    for (const slot of slots) {
      if (!slot.connected) continue;
      updateRayForSlot(slot);
      if (slot.hoveredConsoleBtn) {
        anyConsoleBtnHovered = slot.hoveredConsoleBtn;
      }
      pollGamepad(slot, delta);
    }

    if (vrConsole) {
      vrConsole.setHoveredButton(anyConsoleBtnHovered);
    }
  }

  return {
    update,
    getSlots: () => slots,
  };
}

function createLaserLine() {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const material = new THREE.LineBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.88,
  });
  const line = new THREE.Line(geometry, material);
  line.scale.z = DEFAULT_RAY_LENGTH;
  return line;
}

function createFallbackGripMesh() {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.024, 0.11, 12),
    new THREE.MeshStandardMaterial({
      color: 0x1e2e5c,
      emissive: 0x004466,
      roughness: 0.4,
      metalness: 0.6,
    })
  );
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}
