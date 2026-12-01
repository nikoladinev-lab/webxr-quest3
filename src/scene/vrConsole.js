import * as THREE from 'three';

/**
 * Creates a floating 3D Lab Console inside the virtual room so Meta Quest 3 users
 * can view live WebXR session telemetry and click interactive buttons via raycasting.
 *
 * @param {THREE.Scene} scene
 * @param {Record<string, () => void>} actions
 */
export function createVRConsole(scene, actions) {
  const consoleGroup = new THREE.Group();
  consoleGroup.name = 'VRControlConsole';
  consoleGroup.position.set(-1.95, 1.02, -0.55);
  consoleGroup.rotation.y = Math.PI * 0.32;
  consoleGroup.rotation.x = -0.12;
  scene.add(consoleGroup);

  // Sleek console backing panel
  const panelGeo = new THREE.BoxGeometry(1.12, 0.72, 0.035);
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x0a132c,
    roughness: 0.35,
    metalness: 0.65,
  });
  const panelMesh = new THREE.Mesh(panelGeo, panelMat);
  consoleGroup.add(panelMesh);

  // Glowing frame trim
  const borderGeo = new THREE.EdgesGeometry(panelGeo);
  const borderMat = new THREE.LineBasicMaterial({ color: 0x00e5ff });
  consoleGroup.add(new THREE.LineSegments(borderGeo, borderMat));

  // Telemetry Canvas Header (top half of the 3D panel)
  const statusCanvas = document.createElement('canvas');
  statusCanvas.width = 640;
  statusCanvas.height = 220;
  const ctx = statusCanvas.getContext('2d');
  const statusTexture = new THREE.CanvasTexture(statusCanvas);
  statusTexture.colorSpace = THREE.SRGBColorSpace;

  const statusScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.33),
    new THREE.MeshBasicMaterial({ map: statusTexture })
  );
  statusScreen.position.set(0, 0.16, 0.02);
  consoleGroup.add(statusScreen);

  function redrawStatus({ mode = 'Desktop Preview', refSpace = 'N/A', selection = 'None selected', count = 7 } = {}) {
    ctx.fillStyle = '#071026';
    ctx.fillRect(0, 0, statusCanvas.width, statusCanvas.height);

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, statusCanvas.width - 8, statusCanvas.height - 8);

    ctx.fillStyle = '#00e5ff';
    ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('LAB TELEMETRY & XR CONSOLE', 22, 42);

    ctx.fillStyle = '#d7ecff';
    ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Session: ${mode}`, 22, 90);
    ctx.fillText(`Ref Space: ${refSpace}`, 22, 128);

    ctx.fillStyle = '#7ef3ff';
    ctx.fillText(`Active: ${selection}`, 22, 168);

    ctx.fillStyle = '#9eb3d6';
    ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Objects in Lab: ${count}`, 22, 200);

    statusTexture.needsUpdate = true;
  }

  redrawStatus();

  // Interactive 3D Raycast Buttons
  const buttonDefs = [
    { id: 'spawn', label: '+ Spawn', color: 0x00c6ff, x: -0.34, y: -0.1, w: 0.31, h: 0.12 },
    { id: 'color', label: 'Cycle Color', color: 0xb84dff, x: 0.0, y: -0.1, w: 0.31, h: 0.12 },
    { id: 'spin', label: 'Spin Object', color: 0x36f5a3, x: 0.34, y: -0.1, w: 0.31, h: 0.12 },
    { id: 'reset', label: 'Reset Lab', color: 0xffbe4d, x: -0.18, y: -0.25, w: 0.44, h: 0.11 },
    { id: 'exitvr', label: 'Exit VR', color: 0xff5d7a, x: 0.28, y: -0.25, w: 0.38, h: 0.11 },
  ];

  const buttonMeshes = [];

  for (const def of buttonDefs) {
    const btnMesh = createButtonMesh(def);
    btnMesh.position.set(def.x, def.y, 0.026);
    btnMesh.userData = {
      isConsoleButton: true,
      actionId: def.id,
      baseColor: def.color,
      hovered: false,
    };
    consoleGroup.add(btnMesh);
    buttonMeshes.push(btnMesh);
  }

  function triggerButton(actionId) {
    const fn = actions[actionId];
    if (typeof fn === 'function') {
      fn();
    }
  }

  function setHoveredButton(meshOrNull) {
    for (const btn of buttonMeshes) {
      const hovered = btn === meshOrNull;
      btn.userData.hovered = hovered;
      btn.scale.setScalar(hovered ? 1.07 : 1.0);
      btn.material.emissiveIntensity = hovered ? 0.65 : 0.25;
    }
  }

  return {
    group: consoleGroup,
    getButtons: () => buttonMeshes,
    triggerButton,
    setHoveredButton,
    updateStatus: redrawStatus,
  };
}

function createButtonMesh({ label, color, w, h }) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0d1b3e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const hexCss = '#' + color.toString(16).padStart(6, '0');
  ctx.strokeStyle = hexCss;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.BoxGeometry(w, h, 0.022);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: color,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.2,
  });

  return new THREE.Mesh(geo, mat);
}
