import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { createLabEnvironment } from './scene/labEnvironment.js';
import { createInteractiveObjectManager } from './scene/interactiveObjects.js';
import { createVRConsole } from './scene/vrConsole.js';
import { createXRManager } from './xr/xrManager.js';
import { createControllerManager } from './xr/controllerManager.js';
import { createUIManager } from './ui/uiManager.js';

function initApp() {
  const container = document.getElementById('canvas-container');

  // --- Renderer (tuned for Meta Quest 3 + Desktop WebGL2) ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.xr.enabled = true;
  container.appendChild(renderer.domElement);

  // --- Scene & Camera ---
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    65,
    window.innerWidth / window.innerHeight,
    0.05,
    60
  );
  camera.position.set(0, 1.65, 2.35);

  // --- Desktop OrbitControls ---
  const orbitControls = new OrbitControls(camera, renderer.domElement);
  orbitControls.target.set(0, 1.45, -1.9);
  orbitControls.enableDamping = true;
  orbitControls.dampingFactor = 0.07;
  orbitControls.maxDistance = 9.5;
  orbitControls.minDistance = 0.9;
  orbitControls.maxPolarAngle = Math.PI * 0.49;
  orbitControls.update();

  // --- Scene Modules ---
  const labEnvironment = createLabEnvironment(scene);

  let uiManager = null;
  let vrConsole = null;
  let xrManager = null;

  const syncConsoleTelemetry = () => {
    if (!vrConsole || !xrManager) return;
    const selected = interactiveObjects.getSelected();
    const selText = selected
      ? `${selected.userData.shapeName} (${selected.userData.colorName})`
      : 'None selected';
    const mode = xrManager.isPresenting() ? xrManager.getMode() : 'Desktop Preview';
    const refSpace = xrManager.isPresenting() ? xrManager.getActiveRefSpace() : 'OrbitControls';

    vrConsole.updateStatus({
      mode,
      refSpace,
      selection: selText,
      count: interactiveObjects.getObjects().length,
    });
  };

  const interactiveObjects = createInteractiveObjectManager(scene, {
    onSelectionChange(info) {
      uiManager?.updateSelection(info);
      syncConsoleTelemetry();
    },
  });

  const labActions = {
    spawn() {
      interactiveObjects.spawnObject();
      syncConsoleTelemetry();
    },
    color() {
      const target = interactiveObjects.getSelected() || interactiveObjects.getObjects()[0];
      if (target) {
        interactiveObjects.selectObject(target);
        interactiveObjects.cycleColor(target);
        syncConsoleTelemetry();
      }
    },
    spin() {
      const target = interactiveObjects.getSelected() || interactiveObjects.getObjects()[0];
      if (target) {
        interactiveObjects.selectObject(target);
        interactiveObjects.spinObject(target);
      }
    },
    reset() {
      interactiveObjects.resetLab();
      syncConsoleTelemetry();
    },
    exitvr() {
      xrManager?.endSession();
    },
  };

  vrConsole = createVRConsole(scene, labActions);

  // --- WebXR Session & Controller Managers ---
  xrManager = createXRManager(renderer, {
    onCapabilitiesChange(caps) {
      uiManager?.updateCapabilities(caps, xrManager.isPresenting(), xrManager.getMode());
    },
    onSessionStart(info) {
      orbitControls.enabled = false;
      labEnvironment.setPassthroughMode(info.mode === 'immersive-ar');
      uiManager?.updateCapabilities(
        xrManager.getCapabilities(),
        true,
        info.mode
      );
      syncConsoleTelemetry();
    },
    onSessionEnd() {
      orbitControls.enabled = true;
      labEnvironment.setPassthroughMode(false);
      camera.position.set(0, 1.65, 2.35);
      orbitControls.target.set(0, 1.45, -1.9);
      orbitControls.update();
      uiManager?.updateCapabilities(xrManager.getCapabilities(), false, null);
      syncConsoleTelemetry();
    },
  });

  const controllerManager = createControllerManager({
    renderer,
    scene,
    interactiveObjects,
    vrConsole,
  });

  // --- UI Manager ---
  uiManager = createUIManager({
    async onToggleVR() {
      try {
        if (xrManager.isPresenting()) {
          await xrManager.endSession();
        } else {
          await xrManager.startVR();
        }
      } catch (err) {
        uiManager.showNotice(`VR start failed: ${err?.message || 'Unknown error'}`);
      }
    },
    async onToggleAR() {
      try {
        if (xrManager.isPresenting()) {
          await xrManager.endSession();
        } else {
          await xrManager.startAR();
        }
      } catch (err) {
        uiManager.showNotice(`AR start failed: ${err?.message || 'Unknown error'}`);
      }
    },
    onSpawn: labActions.spawn,
    onColor: labActions.color,
    onSpin: labActions.spin,
    onReset: labActions.reset,
  });

  // Initial capability probe
  xrManager.checkSupport().then(() => syncConsoleTelemetry());

  // --- Desktop Mouse Raycasting (Click to select / interact) ---
  const mouseRaycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownPos = null;

  function updatePointerNdc(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  renderer.domElement.addEventListener('pointerdown', (event) => {
    pointerDownPos = { x: event.clientX, y: event.clientY };
  });

  renderer.domElement.addEventListener('pointermove', (event) => {
    if (xrManager.isPresenting()) return;
    updatePointerNdc(event);
    mouseRaycaster.setFromCamera(pointerNdc, camera);

    const objHits = mouseRaycaster.intersectObjects(interactiveObjects.getObjects(), false);
    const btnHits = mouseRaycaster.intersectObjects(vrConsole.getButtons(), false);

    interactiveObjects.clearAllHovers('desktop-mouse');
    vrConsole.setHoveredButton(null);

    if (btnHits.length > 0 && (objHits.length === 0 || btnHits[0].distance <= objHits[0].distance)) {
      vrConsole.setHoveredButton(btnHits[0].object);
      renderer.domElement.style.cursor = 'pointer';
    } else if (objHits.length > 0) {
      interactiveObjects.setHovered(objHits[0].object, 'desktop-mouse', true);
      renderer.domElement.style.cursor = 'pointer';
    } else {
      renderer.domElement.style.cursor = 'grab';
    }
  });

  renderer.domElement.addEventListener('pointerup', (event) => {
    if (xrManager.isPresenting() || !pointerDownPos) return;
    const dx = event.clientX - pointerDownPos.x;
    const dy = event.clientY - pointerDownPos.y;
    pointerDownPos = null;

    // Ignore orbit drags
    if (Math.hypot(dx, dy) > 6) return;

    updatePointerNdc(event);
    mouseRaycaster.setFromCamera(pointerNdc, camera);

    const objHits = mouseRaycaster.intersectObjects(interactiveObjects.getObjects(), false);
    const btnHits = mouseRaycaster.intersectObjects(vrConsole.getButtons(), false);

    if (btnHits.length > 0 && (objHits.length === 0 || btnHits[0].distance <= objHits[0].distance)) {
      vrConsole.triggerButton(btnHits[0].object.userData.actionId);
      return;
    }

    if (objHits.length > 0) {
      const hitMesh = objHits[0].object;
      if (interactiveObjects.getSelected() === hitMesh) {
        interactiveObjects.cycleColor(hitMesh);
      } else {
        interactiveObjects.selectObject(hitMesh);
      }
      syncConsoleTelemetry();
    } else {
      interactiveObjects.selectObject(null);
    }
  });

  // --- Window Resize Handling ---
  window.addEventListener('resize', () => {
    if (xrManager.isPresenting()) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --- Main Render / XR Animation Loop ---
  const clock = new THREE.Clock();

  renderer.setAnimationLoop(() => {
    const delta = clock.getDelta();
    const elapsed = clock.elapsedTime;

    if (!xrManager.isPresenting()) {
      orbitControls.update();
    } else {
      controllerManager.update(delta);
    }

    labEnvironment.update(elapsed);
    interactiveObjects.update(delta, elapsed, camera);

    renderer.render(scene, camera);
  });

  // Expose diagnostic handle for testing & verification
  window.__WEBXR_PLAYGROUND__ = {
    renderer,
    scene,
    camera,
    xrManager,
    interactiveObjects,
    controllerManager,
    vrConsole,
    labEnvironment,
    labActions,
  };
}

initApp();
