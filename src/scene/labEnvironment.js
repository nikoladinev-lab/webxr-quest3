import * as THREE from 'three';

/**
 * Creates the futuristic 3D WebXR laboratory environment optimized for Meta Quest 3.
 * Keeps draw calls and triangle counts low while preserving atmospheric lighting,
 * shadows, a crisp shader-based floor grid, and a floating holographic welcome sign.
 *
 * @param {THREE.Scene} scene
 */
export function createLabEnvironment(scene) {
  const labGroup = new THREE.Group();
  labGroup.name = 'LabEnvironment';
  scene.add(labGroup);

  // Groups separated so optional AR passthrough can hide opaque walls/floor cleanly
  const enclosureGroup = new THREE.Group();
  enclosureGroup.name = 'LabEnclosure';
  labGroup.add(enclosureGroup);

  const propsGroup = new THREE.Group();
  propsGroup.name = 'LabProps';
  labGroup.add(propsGroup);

  // Atmospheric background & subtle depth fog
  const bgColor = new THREE.Color(0x050814);
  scene.background = bgColor;
  scene.fog = new THREE.FogExp2(0x050814, 0.026);

  // --- Lighting (efficient setup tuned for Quest 3 72-120Hz) ---
  const hemiLight = new THREE.HemisphereLight(0x88d4ff, 0x0b1229, 0.9);
  hemiLight.position.set(0, 8, 0);
  labGroup.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xe4f5ff, 1.85);
  keyLight.position.set(4.5, 8.5, 4.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  const shadowExtent = 7.5;
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.bias = -0.0005;
  labGroup.add(keyLight);

  // Colored rim lights (non-shadow-casting for performance)
  const cyanAccent = new THREE.PointLight(0x00e5ff, 4.5, 16, 1.6);
  cyanAccent.position.set(-4.5, 3.2, -3.5);
  labGroup.add(cyanAccent);

  const magentaAccent = new THREE.PointLight(0xb84dff, 4.2, 16, 1.6);
  magentaAccent.position.set(4.5, 3.2, -3.5);
  labGroup.add(magentaAccent);

  // --- Solid Floor Base (receives shadows) ---
  const floorGeo = new THREE.CircleGeometry(14, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x080f22,
    roughness: 0.72,
    metalness: 0.25,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  enclosureGroup.add(floorMesh);

  // --- Anti-Aliased Futuristic Shader Grid Overlay ---
  const gridGeo = new THREE.PlaneGeometry(26, 26);
  const gridMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(0x00e5ff) },
      uSecondaryColor: { value: new THREE.Color(0x7c4dff) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      varying vec3 vWorldPos;

      float gridLine(vec2 coord, float scale, float thickness) {
        vec2 p = coord * scale;
        vec2 grid = abs(fract(p - 0.5) - 0.5) / (fwidth(p) * thickness);
        float line = min(grid.x, grid.y);
        return 1.0 - min(line, 1.0);
      }

      void main() {
        float dist = length(vWorldPos.xz);
        float radialFade = 1.0 - smoothstep(5.5, 12.8, dist);
        if (radialFade <= 0.001) discard;

        float minor = gridLine(vWorldPos.xz, 2.0, 1.15) * 0.24;
        float major = gridLine(vWorldPos.xz, 0.5, 1.55) * 0.65;

        // Subtle outward energy pulse wave
        float pulseRing = smoothstep(0.18, 0.0, abs(fract(dist * 0.14 - uTime * 0.18) - 0.5));
        vec3 col = mix(uPrimaryColor, uSecondaryColor, smoothstep(1.5, 9.5, dist));
        col += uPrimaryColor * pulseRing * 0.35;

        float alpha = clamp((minor + major + pulseRing * 0.12) * radialFade, 0.0, 0.9);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const gridMesh = new THREE.Mesh(gridGeo, gridMat);
  gridMesh.rotation.x = -Math.PI / 2;
  gridMesh.position.y = 0.003;
  enclosureGroup.add(gridMesh);

  // --- Central Lab Platform Rings ---
  const platformRingGeo = new THREE.RingGeometry(1.75, 1.86, 64);
  const platformRingMat = new THREE.MeshBasicMaterial({
    color: 0x35f2ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const platformRing = new THREE.Mesh(platformRingGeo, platformRingMat);
  platformRing.rotation.x = -Math.PI / 2;
  platformRing.position.y = 0.008;
  propsGroup.add(platformRing);

  const outerRingGeo = new THREE.RingGeometry(3.45, 3.52, 64);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0xa66bff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.008;
  propsGroup.add(outerRing);

  // --- Spacious Octagonal Chamber Walls & Illuminated Pylons ---
  const chamberRadius = 11.5;
  const wallHeight = 6.8;
  const wallSides = 8;

  const wallGeo = new THREE.CylinderGeometry(
    chamberRadius,
    chamberRadius,
    wallHeight,
    wallSides,
    1,
    true
  );
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x101c3d,
    roughness: 0.58,
    metalness: 0.35,
    side: THREE.BackSide,
  });
  const chamberWalls = new THREE.Mesh(wallGeo, wallMat);
  chamberWalls.position.y = wallHeight / 2;
  chamberWalls.rotation.y = Math.PI / wallSides;
  enclosureGroup.add(chamberWalls);

  // Horizontal glowing wall trim rings for clear architectural depth
  const trimRingGeo = new THREE.CylinderGeometry(
    chamberRadius - 0.12,
    chamberRadius - 0.12,
    0.05,
    wallSides,
    1,
    true
  );
  const trimRingMat = new THREE.MeshBasicMaterial({
    color: 0x00c8ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
  });
  for (const trimY of [0.35, 3.85, wallHeight - 0.25]) {
    const trim = new THREE.Mesh(trimRingGeo, trimRingMat);
    trim.position.y = trimY;
    trim.rotation.y = Math.PI / wallSides;
    enclosureGroup.add(trim);
  }

  // Ceiling dome ring
  const ceilingGeo = new THREE.CircleGeometry(chamberRadius + 0.2, wallSides);
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x060b1c,
    roughness: 0.85,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.position.y = wallHeight;
  ceiling.rotation.x = Math.PI / 2;
  ceiling.rotation.z = Math.PI / wallSides;
  enclosureGroup.add(ceiling);

  const skylightTorus = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.06, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff })
  );
  skylightTorus.rotation.x = Math.PI / 2;
  skylightTorus.position.y = wallHeight - 0.15;
  enclosureGroup.add(skylightTorus);

  // Architectural vertical energy pillars at the 8 chamber corners
  const pylonGeo = new THREE.BoxGeometry(0.28, wallHeight - 0.3, 0.28);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x132042,
    roughness: 0.4,
    metalness: 0.65,
  });
  const stripGeo = new THREE.BoxGeometry(0.06, wallHeight - 1.0, 0.06);
  const cyanStripMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  const violetStripMat = new THREE.MeshBasicMaterial({ color: 0xb84dff });

  for (let i = 0; i < wallSides; i++) {
    const angle = (i / wallSides) * Math.PI * 2 + Math.PI / wallSides;
    const x = Math.cos(angle) * (chamberRadius - 0.25);
    const z = Math.sin(angle) * (chamberRadius - 0.25);

    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(x, (wallHeight - 0.3) / 2, z);
    pylon.lookAt(0, (wallHeight - 0.3) / 2, 0);
    enclosureGroup.add(pylon);

    const strip = new THREE.Mesh(stripGeo, i % 2 === 0 ? cyanStripMat : violetStripMat);
    strip.position.set(
      Math.cos(angle) * (chamberRadius - 0.42),
      wallHeight / 2,
      Math.sin(angle) * (chamberRadius - 0.42)
    );
    strip.lookAt(0, wallHeight / 2, 0);
    enclosureGroup.add(strip);
  }

  // --- Welcome Sign: "WELCOME TO WEBXR PLAYGROUND" ---
  const welcomeSign = createWelcomeSign();
  welcomeSign.position.set(0, 2.95, -4.3);
  propsGroup.add(welcomeSign);

  // --- Decorative Corner Hologram Beacons ---
  const beaconPositions = [
    [-3.6, 0, -3.6],
    [3.6, 0, -3.6],
    [-3.6, 0, 3.6],
    [3.6, 0, 3.6],
  ];
  const beacons = [];
  const baseGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.22, 16);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x18274d,
    metalness: 0.7,
    roughness: 0.3,
  });
  const crystalGeo = new THREE.OctahedronGeometry(0.18, 0);

  beaconPositions.forEach(([bx, by, bz], idx) => {
    const pedestal = new THREE.Mesh(baseGeo, baseMat);
    pedestal.position.set(bx, by + 0.11, bz);
    pedestal.receiveShadow = true;
    propsGroup.add(pedestal);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: idx % 2 === 0 ? 0x00e5ff : 0xb84dff,
      emissive: idx % 2 === 0 ? 0x007799 : 0x5c1a99,
      emissiveIntensity: 0.8,
      metalness: 0.2,
      roughness: 0.2,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(bx, 0.65, bz);
    propsGroup.add(crystal);
    beacons.push({ crystal, phase: idx * 1.4 });
  });

  // --- Floating Energy Dust Motes ---
  const particleCount = 160;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const r = 1.5 + Math.random() * 8.5;
    const theta = Math.random() * Math.PI * 2;
    particlePositions[i * 3] = Math.cos(theta) * r;
    particlePositions[i * 3 + 1] = 0.4 + Math.random() * 4.8;
    particlePositions[i * 3 + 2] = Math.sin(theta) * r;
  }
  const particlesGeo = new THREE.BufferGeometry();
  particlesGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particlesMat = new THREE.PointsMaterial({
    color: 0x72f2ff,
    size: 0.045,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const particles = new THREE.Points(particlesGeo, particlesMat);
  propsGroup.add(particles);

  let passthroughActive = false;

  return {
    update(elapsedTime) {
      gridMat.uniforms.uTime.value = elapsedTime;
      welcomeSign.position.y = 2.95 + Math.sin(elapsedTime * 1.2) * 0.05;
      particles.rotation.y = elapsedTime * 0.025;

      for (const b of beacons) {
        b.crystal.rotation.y = elapsedTime * 0.9 + b.phase;
        b.crystal.position.y = 0.62 + Math.sin(elapsedTime * 1.8 + b.phase) * 0.08;
      }
    },

    /**
     * Toggles opaque room enclosure for optional AR passthrough mode on Quest 3.
     * @param {boolean} enabled
     */
    setPassthroughMode(enabled) {
      passthroughActive = Boolean(enabled);
      enclosureGroup.visible = !passthroughActive;
      scene.background = passthroughActive ? null : bgColor;
      scene.fog = passthroughActive ? null : new THREE.FogExp2(0x050814, 0.026);
    },
  };
}

/**
 * Generates the floating 3D holographic sign reading "WELCOME TO WEBXR PLAYGROUND".
 */
function createWelcomeSign() {
  const group = new THREE.Group();
  group.name = 'WelcomeSign';

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Panel background
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, 'rgba(6, 17, 44, 0.92)');
  grad.addColorStop(0.5, 'rgba(12, 26, 66, 0.94)');
  grad.addColorStop(1, 'rgba(22, 14, 54, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(0, 229, 255, 0.04)';
  for (let y = 0; y < canvas.height; y += 8) {
    ctx.fillRect(0, y, canvas.width, 2);
  }

  // Outer glowing border
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // Corner accents
  ctx.strokeStyle = '#b84dff';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);

  // Main headline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 229, 255, 0.85)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('WELCOME TO WEBXR PLAYGROUND', canvas.width / 2, 132);

  // Subtitle
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#7ef3ff';
  ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('META QUEST 3 · INTERACTIVE 3D LABORATORY', canvas.width / 2, 214);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const signGeo = new THREE.PlaneGeometry(4.4, 1.1);
  const signMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  group.add(signMesh);

  // Thin metallic backing bar for 3D depth
  const frameGeo = new THREE.BoxGeometry(4.52, 1.22, 0.05);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x111d3d,
    metalness: 0.75,
    roughness: 0.25,
  });
  const frameMesh = new THREE.Mesh(frameGeo, frameMat);
  frameMesh.position.z = -0.04;
  group.add(frameMesh);

  return group;
}
