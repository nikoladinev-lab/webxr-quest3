# WebXR Playground – Meta Quest 3

An interactive, futuristic 3D virtual reality laboratory built with **HTML5, CSS3, JavaScript (ES Modules), Three.js (`0.170.0`), WebGL2, and the WebXR Device API**, engineered specifically to run directly in the **Meta Quest Browser** on Meta Quest 3 without installing a native app.

---

## Key Features

### Futuristic 3D Laboratory
- Spacious octagonal chamber (`23m` diameter) with glowing architectural trim rings, corner hologram beacons, and ambient floating particles.
- Anti-aliased analytical GLSL shader floor grid with subtle energy pulse waves.
- Efficient lighting & shadows (`HemisphereLight`, non-shadow-casting colored accent lights, and a `1024×1024` `PCFSoftShadowMap` key light tuned for Quest 3 72–120Hz frame pacing).
- Floating holographic sign reading **"WELCOME TO WEBXR PLAYGROUND"**.
- Animated 3D geometric shapes (`Cube`, `Sphere`, `Cone`, `Torus`, `Octahedron`, `TorusKnot`, `Icosahedron`) with shared cached geometries.

### Real WebXR & Meta Quest 3 Controls
- **WebXR Capability Detection:** Uses `navigator.xr.isSessionSupported('immersive-vr')` and safely probes optional `immersive-ar`.
- **Session Lifecycle:** Calls `navigator.xr.requestSession('immersive-vr')` with `requiredFeatures: ['local-floor']` and `optionalFeatures: ['bounded-floor', 'hand-tracking', 'layers']`, automatically selecting `bounded-floor` when available and falling back gracefully to `local-floor` / `local`.
- **Dual Quest 3 Controllers & Raycasting:** Live laser pointers and hit reticles using `XRControllerModelFactory` (with fallback grips) and optional `XRHandModelFactory` hand tracking.
- **Trigger (`selectstart`):** Point at an object and press Trigger to select it; press Trigger on the selected object again to cycle its color. Point at the floating 3D **Lab Telemetry & XR Console** buttons (`+ Spawn`, `Cycle Color`, `Spin Object`, `Reset Lab`, `Exit VR`) to activate them directly in VR.
- **Grip / Squeeze (`squeezestart` / `squeezeend`):** Hold Grip while pointing at an object to grab, move, and rotate it in full 6DoF. Squeeze while pointing at empty space to spawn a new shape ahead of the controller.
- **Thumbsticks & Face Buttons:**
  - Thumbstick Y-axis: Push/pull the active object closer or farther.
  - Thumbstick X-axis: Rotate the active object.
  - **A / X** (`buttons[4]`): Cycle color of hovered/selected object.
  - **B / Y** (`buttons[5]`): Spawn a new geometric object.

### Responsive Desktop & Quest Browser UI
- Welcome & diagnostics overlay showing HTTPS secure-context status, `navigator.xr`, `immersive-vr`, reference spaces, optional hand tracking, and optional `immersive-ar`.
- Full **Desktop 3D Preview** mode with `OrbitControls`, mouse click selection/color cycling, toolbar buttons, and keyboard shortcuts (`Space` = Spawn, `C` = Cycle Color, `R` = Spin, `Esc` = Toggle Overlay).

---

## Project Structure

```text
webxr-playground-quest3/
├── index.html                  # Entry HTML, importmap (Three.js 0.170.0), HUD & Welcome UI
├── styles/
│   └── main.css                # Responsive dark-glass futuristic styling
├── src/
│   ├── main.js                 # Renderer, camera, OrbitControls, mouse raycast & main loop
│   ├── scene/
│   │   ├── labEnvironment.js   # Chamber geometry, shader grid floor, lighting & welcome sign
│   │   ├── interactiveObjects.js # Shared-geometry shapes, selection, color cycling & 6DoF grab
│   │   └── vrConsole.js        # In-VR 3D telemetry screen & raycast-clickable buttons
│   ├── ui/
│   │   └── uiManager.js        # Compatibility badge, desktop toolbar & keyboard shortcuts
│   └── xr/
│       ├── xrManager.js        # WebXR session detection, reference spaces & AR/VR lifecycle
│       └── controllerManager.js # Dual controller raycasting, haptics, gamepad & hand tracking
└── README.md
```

---

## Running Locally

Because WebXR uses ES modules and requires a **secure context** (`https://` or `http://localhost`), serve the folder over HTTP rather than opening `index.html` via `file://`.

### Option A: Node / npx
```bash
npx serve .
```
Then open `http://localhost:3000` in Chrome or Edge.

### Option B: Python
```bash
python -m http.server 8080
```
Then open `http://localhost:8080`.

### Option C: Windows PowerShell (no extra tools required)
Use any static HTTP server or VS Code **Live Server** extension serving the project root on `http://localhost:8080`.

> **Testing on Quest 3 from localhost via USB:** Connect your Meta Quest 3 via USB-C with Developer Mode + ADB enabled and run `adb reverse tcp:8080 tcp:8080`, then open `http://localhost:8080` inside the Meta Quest Browser. For wireless access without USB, deploy to an HTTPS host below.

---

## Deploying to an HTTPS Host (Recommended for Quest 3)

WebXR **strictly requires HTTPS** on non-localhost URLs. This project has zero build steps and deploys directly to any static HTTPS host.

### Option 1: GitHub Pages
1. Create a new GitHub repository and push all files in `webxr-playground-quest3/` to the `main` branch.
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select `main` and `/ (root)`, then click **Save**.
4. Wait ~1 minute for GitHub to publish your HTTPS URL (`https://<username>.github.io/<repo-name>/`).

### Option 2: Netlify (Drag & Drop or Git)
1. Go to [https://app.netlify.com/](https://app.netlify.com/) and sign in.
2. Click **Add new site** → **Deploy manually**.
3. Drag and drop the `webxr-playground-quest3` folder onto the upload zone.
4. Netlify immediately provisions an HTTPS URL (e.g. `https://your-site-name.netlify.app`).

### Option 3: Cloudflare Pages
1. In Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Upload assets** (or connect your Git repo).
2. Upload the `webxr-playground-quest3` folder with no build command and output directory `/`.

---

## Opening in Meta Quest 3 (Meta Quest Browser)

1. Put on your **Meta Quest 3** headset and connect to Wi-Fi.
2. Open the built-in **Meta Quest Browser** from your Universal Menu.
3. Navigate to your deployed **HTTPS URL** (e.g., `https://<username>.github.io/<repo>/` or Netlify URL).
4. On the welcome panel, confirm the compatibility indicator shows **WebXR Ready** and **`immersive-vr`: Supported**.
5. Click **Enter VR** (or optionally **Enter AR Passthrough** to view the floating lab objects over your physical room).
6. Use your Quest Touch Plus controllers:
   - **Aim** the laser pointer at any floating shape or the floating 3D console on your left.
   - **Trigger** to select (press Trigger again on the selected object to cycle its color).
   - **Grip (Squeeze)** on an object to grab/move/rotate it in 6DoF; squeeze in empty space to spawn a new shape.
   - **Thumbstick** to push/pull or rotate the active object.
   - Click **Exit VR** on the 3D console (or press the Quest menu button → Exit) to return cleanly to the browser UI.

---

## Browser & Verification Notes

- **Verified in Headless Google Chrome (Desktop WebGL2 + Simulated WebXR/Controllers):**
  - Zero console errors, zero uncaught exceptions, and zero failed network/resource requests.
  - All Three.js `0.170.0` ES modules (`three.module.min.js`, `OrbitControls`, `XRControllerModelFactory`, `XRHandModelFactory`) loaded cleanly.
  - Verified desktop 3D lab rendering, window resize handling, object selection, spawning, color cycling, spin animation, and lab reset.
  - Verified WebXR capability UI state transitions (`isSessionSupported` simulation) and controller raycasting, trigger selection, color cycling, 6DoF grip attach/move/release, empty-space spawning, and 3D VR Console button activation.
- **Requires Physical Meta Quest 3 Hardware:**
  - Actual stereoscopic headset rendering at 72–120Hz, Touch Plus controller `.glb` profile rendering, controller haptics, `bounded-floor` guardian boundary alignment, optical hand-tracking pinch gestures, and Quest 3 color passthrough (`immersive-ar`).
