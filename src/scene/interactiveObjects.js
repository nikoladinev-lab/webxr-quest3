import * as THREE from 'three';

const PALETTE = [
  { name: 'Cyber Cyan', hex: 0x00e5ff },
  { name: 'Neon Violet', hex: 0xb84dff },
  { name: 'Quantum Mint', hex: 0x36f5a3 },
  { name: 'Solar Amber', hex: 0xffbe4d },
  { name: 'Plasma Rose', hex: 0xff4d8d },
  { name: 'Cobalt Blue', hex: 0x4d88ff },
  { name: 'Pure Titanium', hex: 0xe6f2ff },
];

const MAX_OBJECTS = 28;

/**
 * Manages interactive geometric objects in the WebXR laboratory:
 * spawning, selection, hovering, color cycling, rotation, and 6DoF VR grabbing.
 *
 * @param {THREE.Scene} scene
 * @param {{ onSelectionChange?: (info: object|null) => void }} callbacks
 */
export function createInteractiveObjectManager(scene, callbacks = {}) {
  const objectsGroup = new THREE.Group();
  objectsGroup.name = 'InteractiveObjects';
  scene.add(objectsGroup);

  // Shared geometry cache to keep GPU footprint lightweight on Meta Quest 3
  const geometryFactories = {
    Cube: () => new THREE.BoxGeometry(0.42, 0.42, 0.42),
    Sphere: () => new THREE.SphereGeometry(0.26, 24, 18),
    Cone: () => new THREE.ConeGeometry(0.25, 0.48, 24),
    Torus: () => new THREE.TorusGeometry(0.24, 0.085, 16, 36),
    Octahedron: () => new THREE.OctahedronGeometry(0.29, 0),
    TorusKnot: () => new THREE.TorusKnotGeometry(0.21, 0.065, 64, 12),
    Icosahedron: () => new THREE.IcosahedronGeometry(0.27, 0),
  };

  const geometryCache = {};
  for (const [key, factory] of Object.entries(geometryFactories)) {
    geometryCache[key] = factory();
  }
  const shapeKeys = Object.keys(geometryCache);

  // Selection indicator ring that follows the currently selected object
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.41, 40),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  selectionRing.visible = false;
  scene.add(selectionRing);

  const items = [];
  let selectedMesh = null;
  let nextId = 1;
  let spawnCounter = 0;

  const initialPresets = [
    { shape: 'Cube', pos: [-1.45, 1.35, -2.0], colorIndex: 0 },
    { shape: 'Sphere', pos: [-0.5, 1.65, -2.35], colorIndex: 1 },
    { shape: 'Cone', pos: [0.5, 1.65, -2.35], colorIndex: 2 },
    { shape: 'Torus', pos: [1.45, 1.35, -2.0], colorIndex: 3 },
    { shape: 'TorusKnot', pos: [0.0, 1.25, -1.65], colorIndex: 4 },
    { shape: 'Octahedron', pos: [-2.05, 1.85, -1.65], colorIndex: 5 },
    { shape: 'Icosahedron', pos: [2.05, 1.85, -1.65], colorIndex: 0 },
  ];

  function createObjectMesh({ shape, pos, colorIndex, isSpawned = false, quaternion = null }) {
    const geometry = geometryCache[shape] || geometryCache.Cube;
    const paletteEntry = PALETTE[colorIndex % PALETTE.length];

    const material = new THREE.MeshStandardMaterial({
      color: paletteEntry.hex,
      emissive: paletteEntry.hex,
      emissiveIntensity: 0.14,
      roughness: 0.25,
      metalness: 0.35,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (quaternion) {
      mesh.quaternion.copy(quaternion);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `${shape}-${nextId}`;

    mesh.userData = {
      id: nextId++,
      shapeName: shape,
      colorIndex: colorIndex % PALETTE.length,
      colorName: paletteEntry.name,
      hoveredBy: new Set(),
      grabbedBy: null,
      baseY: pos[1],
      bobPhase: Math.random() * Math.PI * 2,
      rotSpeed: new THREE.Vector3(
        (Math.random() - 0.5) * 0.45,
        0.35 + Math.random() * 0.45,
        (Math.random() - 0.5) * 0.25
      ),
      spinBoost: 0,
      targetScale: 1,
      isSpawned,
    };

    objectsGroup.add(mesh);
    items.push(mesh);
    return mesh;
  }

  function populateInitialObjects() {
    for (const preset of initialPresets) {
      createObjectMesh({
        shape: preset.shape,
        pos: preset.pos,
        colorIndex: preset.colorIndex,
        isSpawned: false,
      });
    }
  }

  function notifySelection() {
    if (!callbacks.onSelectionChange) return;
    if (!selectedMesh) {
      callbacks.onSelectionChange(null);
      return;
    }
    const { id, shapeName, colorName, isSpawned } = selectedMesh.userData;
    callbacks.onSelectionChange({ id, shapeName, colorName, isSpawned });
  }

  function selectObject(mesh) {
    if (mesh && !items.includes(mesh)) return null;
    selectedMesh = mesh || null;
    notifySelection();
    return selectedMesh;
  }

  function cycleColor(mesh = selectedMesh) {
    if (!mesh || !mesh.material) return null;
    const nextIdx = (mesh.userData.colorIndex + 1) % PALETTE.length;
    const entry = PALETTE[nextIdx];
    mesh.userData.colorIndex = nextIdx;
    mesh.userData.colorName = entry.name;
    mesh.material.color.setHex(entry.hex);
    mesh.material.emissive.setHex(entry.hex);
    mesh.userData.targetScale = 1.16;
    if (mesh === selectedMesh) {
      notifySelection();
    }
    return entry;
  }

  function spinObject(mesh = selectedMesh) {
    if (!mesh) return;
    mesh.userData.spinBoost = 6.0;
    mesh.userData.targetScale = 1.14;
  }

  function spawnObject(worldPos = null, worldQuat = null) {
    // Enforce cap so Quest 3 maintains smooth 72-120Hz frame pacing
    if (items.length >= MAX_OBJECTS) {
      const oldestSpawnedIdx = items.findIndex((m) => m.userData.isSpawned && m !== selectedMesh && !m.userData.grabbedBy);
      if (oldestSpawnedIdx !== -1) {
        const [removed] = items.splice(oldestSpawnedIdx, 1);
        removed.parent?.remove(removed);
        removed.material.dispose();
      }
    }

    const shape = shapeKeys[spawnCounter % shapeKeys.length];
    const colorIndex = (spawnCounter + 2) % PALETTE.length;
    spawnCounter++;

    const angle = spawnCounter * 0.85;
    const defaultPos = worldPos
      ? [worldPos.x, Math.max(0.45, worldPos.y), worldPos.z]
      : [
          Math.sin(angle) * 0.95,
          1.35 + (spawnCounter % 3) * 0.22,
          -1.45 - Math.cos(angle) * 0.45,
        ];

    const mesh = createObjectMesh({
      shape,
      pos: defaultPos,
      colorIndex,
      isSpawned: true,
      quaternion: worldQuat,
    });
    mesh.scale.setScalar(0.15);
    mesh.userData.targetScale = 1.0;
    selectObject(mesh);
    return mesh;
  }

  function grabObject(mesh, controller, controllerId) {
    if (!mesh || !controller) return false;

    // If another controller already held this mesh, release cleanly first
    if (mesh.userData.grabbedBy && mesh.userData.grabbedBy !== controllerId) {
      releaseFromParent(mesh);
    }

    mesh.userData.grabbedBy = controllerId;
    controller.attach(mesh);
    selectObject(mesh);
    return true;
  }

  function releaseFromParent(mesh) {
    if (!mesh) return;
    objectsGroup.attach(mesh);
    mesh.userData.grabbedBy = null;
    mesh.userData.baseY = Math.max(0.32, mesh.position.y);
    mesh.position.y = mesh.userData.baseY;
  }

  function releaseByController(controllerId) {
    for (const mesh of items) {
      if (mesh.userData.grabbedBy === controllerId) {
        releaseFromParent(mesh);
        return mesh;
      }
    }
    return null;
  }

  function setHovered(mesh, controllerId, isHovered) {
    if (!mesh || !mesh.userData) return;
    if (isHovered) {
      mesh.userData.hoveredBy.add(controllerId);
    } else {
      mesh.userData.hoveredBy.delete(controllerId);
    }
  }

  function clearAllHovers(controllerId) {
    for (const mesh of items) {
      mesh.userData.hoveredBy.delete(controllerId);
    }
  }

  /**
   * Adjusts selected or grabbed object distance and Y rotation (e.g. via Quest thumbstick).
   */
  function manipulateActive(deltaForward, deltaYaw, referenceOrigin = null) {
    const target = selectedMesh;
    if (!target) return;

    if (Math.abs(deltaYaw) > 0.001) {
      target.rotateY(deltaYaw);
    }

    if (Math.abs(deltaForward) > 0.001) {
      if (target.userData.grabbedBy) {
        // Move along controller local -Z while attached
        target.position.z = THREE.MathUtils.clamp(target.position.z - deltaForward, -6.0, -0.25);
      } else if (referenceOrigin) {
        const dir = new THREE.Vector3().subVectors(target.position, referenceOrigin);
        const dist = dir.length();
        if (dist > 0.05) {
          dir.normalize();
          const newDist = THREE.MathUtils.clamp(dist + deltaForward, 0.55, 7.5);
          target.position.copy(referenceOrigin).addScaledVector(dir, newDist);
          target.position.y = Math.max(0.35, target.position.y);
          target.userData.baseY = target.position.y;
        }
      }
    }
  }

  function resetLab() {
    for (const mesh of items) {
      mesh.parent?.remove(mesh);
      mesh.material.dispose();
    }
    items.length = 0;
    selectedMesh = null;
    spawnCounter = 0;
    populateInitialObjects();
    notifySelection();
  }

  function update(delta, elapsedTime, camera) {
    const dt = Math.min(delta, 0.05);

    for (const mesh of items) {
      const ud = mesh.userData;
      const isGrabbed = Boolean(ud.grabbedBy);
      const isHovered = ud.hoveredBy.size > 0;
      const isSelected = mesh === selectedMesh;

      if (!isGrabbed) {
        // Idle levitation and smooth rotation
        mesh.position.y = ud.baseY + Math.sin(elapsedTime * 1.45 + ud.bobPhase) * 0.07;
        const speedMult = 1 + ud.spinBoost;
        mesh.rotation.x += ud.rotSpeed.x * dt * speedMult;
        mesh.rotation.y += ud.rotSpeed.y * dt * speedMult;
        mesh.rotation.z += ud.rotSpeed.z * dt * speedMult;
      }

      if (ud.spinBoost > 0) {
        ud.spinBoost = Math.max(0, ud.spinBoost - dt * 3.5);
      }

      // Smooth scale feedback
      const desiredScale = isGrabbed ? 1.08 : isHovered ? 1.1 : ud.targetScale;
      const currentScale = mesh.scale.x;
      const nextScale = THREE.MathUtils.lerp(currentScale, desiredScale, 1 - Math.exp(-12 * dt));
      mesh.scale.setScalar(nextScale);
      ud.targetScale = THREE.MathUtils.lerp(ud.targetScale, 1.0, 1 - Math.exp(-6 * dt));

      // Emissive highlight feedback
      const desiredEmissive = isGrabbed ? 0.55 : isSelected ? 0.38 : isHovered ? 0.32 : 0.14;
      mesh.material.emissiveIntensity = THREE.MathUtils.lerp(
        mesh.material.emissiveIntensity,
        desiredEmissive,
        1 - Math.exp(-12 * dt)
      );
    }

    // Update floating selection halo ring
    if (selectedMesh && items.includes(selectedMesh)) {
      const worldPos = new THREE.Vector3();
      selectedMesh.getWorldPosition(worldPos);
      selectionRing.visible = true;
      selectionRing.position.copy(worldPos);
      if (camera) {
        selectionRing.lookAt(camera.position);
      }
      selectionRing.rotation.z = elapsedTime * 0.8;
    } else {
      selectionRing.visible = false;
    }
  }

  populateInitialObjects();

  return {
    getObjects: () => items,
    getSelected: () => selectedMesh,
    selectObject,
    cycleColor,
    spinObject,
    spawnObject,
    grabObject,
    releaseByController,
    setHovered,
    clearAllHovers,
    manipulateActive,
    resetLab,
    update,
    getPalette: () => PALETTE,
  };
}
