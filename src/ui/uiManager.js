/**
 * Manages the responsive HTML5 overlay, WebXR capability indicators,
 * desktop toolbar controls, and keyboard shortcuts.
 */
export function createUIManager(actions) {
  const overlay = document.getElementById('welcome-overlay');
  const hudDot = document.getElementById('hud-xr-dot');
  const hudStatusText = document.getElementById('hud-status-text');

  const btnEnterVRHero = document.getElementById('btn-enter-vr');
  const btnEnterVRLabel = btnEnterVRHero.querySelector('.btn-vr-label');
  const btnEnterVRHud = document.getElementById('btn-enter-vr-hud');

  const btnEnterARHero = document.getElementById('btn-enter-ar');
  const btnEnterARHud = document.getElementById('btn-enter-ar-hud');

  const btnPreviewDesktop = document.getElementById('btn-preview-desktop');
  const btnCloseOverlay = document.getElementById('btn-close-overlay');
  const btnToggleOverlay = document.getElementById('btn-toggle-overlay');

  const btnSpawn = document.getElementById('btn-spawn');
  const btnColor = document.getElementById('btn-color');
  const btnRotate = document.getElementById('btn-rotate');
  const btnReset = document.getElementById('btn-reset');

  const selectionReadout = document.getElementById('selection-readout');

  const compatBadge = document.getElementById('compat-badge');
  const compatSummary = document.getElementById('compat-summary');
  const capHttps = document.getElementById('cap-https');
  const capXr = document.getElementById('cap-xr');
  const capVr = document.getElementById('cap-vr');
  const capRefSpace = document.getElementById('cap-refspace');
  const capHands = document.getElementById('cap-hands');
  const capAr = document.getElementById('cap-ar');

  function setOverlayVisible(visible) {
    overlay.classList.toggle('collapsed', !visible);
    btnToggleOverlay.setAttribute('aria-expanded', String(visible));
  }

  function setCapRow(el, text, tone = '') {
    el.textContent = text;
    el.className = tone;
  }

  function updateCapabilities(caps, isPresenting = false, activeMode = null) {
    setCapRow(
      capHttps,
      caps.isSecureContext ? 'Yes (Secure)' : 'No (Needs HTTPS)',
      caps.isSecureContext ? 'ok' : 'no'
    );
    setCapRow(
      capXr,
      caps.hasNavigatorXR ? 'Available' : 'Not Present',
      caps.hasNavigatorXR ? 'ok' : 'no'
    );
    setCapRow(
      capVr,
      caps.vrSupported ? 'Supported' : 'Unsupported on this browser',
      caps.vrSupported ? 'ok' : 'warn'
    );
    setCapRow(
      capRefSpace,
      caps.refSpaceSupport,
      caps.vrSupported ? 'ok' : 'warn'
    );
    setCapRow(
      capHands,
      caps.handTrackingNote,
      caps.vrSupported ? 'ok' : 'warn'
    );
    setCapRow(
      capAr,
      caps.arSupported ? 'Supported (Quest 3)' : 'Not supported',
      caps.arSupported ? 'ok' : 'warn'
    );

    if (isPresenting) {
      compatBadge.textContent = 'VR Active';
      compatBadge.className = 'compat-badge supported';
      compatSummary.textContent = `Running ${activeMode} session`;
      hudDot.className = 'pulse-dot ready';
      hudStatusText.textContent = `Active: ${activeMode} (${caps.refSpaceSupport})`;
    } else if (caps.vrSupported) {
      compatBadge.textContent = 'WebXR Ready';
      compatBadge.className = 'compat-badge supported';
      compatSummary.textContent = 'Meta Quest / WebXR immersive-vr is ready to launch';
      hudDot.className = 'pulse-dot ready';
      hudStatusText.textContent = 'WebXR Ready · Click Enter VR on Quest 3';
    } else if (!caps.isSecureContext) {
      compatBadge.textContent = 'HTTPS Required';
      compatBadge.className = 'compat-badge unsupported';
      compatSummary.textContent = 'WebXR requires HTTPS (or localhost). Desktop 3D preview active.';
      hudDot.className = 'pulse-dot unavailable';
      hudStatusText.textContent = 'Desktop Preview · HTTPS required for WebXR';
    } else {
      compatBadge.textContent = 'Desktop Mode';
      compatBadge.className = 'compat-badge';
      compatSummary.textContent = 'No VR headset detected in this browser. Desktop 3D lab is active.';
      hudDot.className = 'pulse-dot unavailable';
      hudStatusText.textContent = 'Desktop 3D Mode · Open on Meta Quest 3 for VR';
    }

    // VR buttons
    btnEnterVRHero.disabled = !caps.vrSupported;
    btnEnterVRHud.disabled = !caps.vrSupported;

    if (isPresenting && activeMode === 'immersive-vr') {
      btnEnterVRLabel.textContent = 'Exit VR';
      btnEnterVRHud.textContent = 'Exit VR';
    } else if (caps.vrSupported) {
      btnEnterVRLabel.textContent = 'Enter VR';
      btnEnterVRHud.textContent = 'Enter VR';
    } else {
      btnEnterVRLabel.textContent = 'VR Unavailable (Desktop Preview)';
      btnEnterVRHud.textContent = 'VR Unavailable';
    }

    // Optional AR buttons (shown only if supported by browser/headset)
    const showAR = Boolean(caps.arSupported);
    btnEnterARHero.classList.toggle('hidden', !showAR);
    btnEnterARHud.classList.toggle('hidden', !showAR);
    btnEnterARHero.disabled = !showAR;
    btnEnterARHud.disabled = !showAR;
    btnEnterARHero.textContent =
      isPresenting && activeMode === 'immersive-ar' ? 'Exit AR' : 'Enter AR Passthrough (Optional)';
    btnEnterARHud.textContent =
      isPresenting && activeMode === 'immersive-ar' ? 'Exit AR' : 'Enter AR';
  }

  function updateSelection(info) {
    if (!info) {
      selectionReadout.textContent = 'Desktop: Click an object to select · Drag to orbit · Scroll to zoom';
      btnColor.disabled = true;
      btnRotate.disabled = true;
      return;
    }
    selectionReadout.textContent = `Selected: ${info.shapeName} #${info.id} (${info.colorName}) · Click "Cycle Color" or press C`;
    btnColor.disabled = false;
    btnRotate.disabled = false;
  }

  function showNotice(message) {
    hudStatusText.textContent = message;
  }

  // Wire button events
  const handleVRClick = () => actions.onToggleVR?.();
  const handleARClick = () => actions.onToggleAR?.();

  btnEnterVRHero.addEventListener('click', handleVRClick);
  btnEnterVRHud.addEventListener('click', handleVRClick);
  btnEnterARHero.addEventListener('click', handleARClick);
  btnEnterARHud.addEventListener('click', handleARClick);

  btnPreviewDesktop.addEventListener('click', () => setOverlayVisible(false));
  btnCloseOverlay.addEventListener('click', () => setOverlayVisible(false));
  btnToggleOverlay.addEventListener('click', () => {
    const isCollapsed = overlay.classList.contains('collapsed');
    setOverlayVisible(isCollapsed);
  });

  btnSpawn.addEventListener('click', () => actions.onSpawn?.());
  btnColor.addEventListener('click', () => actions.onColor?.());
  btnRotate.addEventListener('click', () => actions.onSpin?.());
  btnReset.addEventListener('click', () => actions.onReset?.());

  // Desktop keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'Space') {
      e.preventDefault();
      actions.onSpawn?.();
    } else if (e.key === 'c' || e.key === 'C') {
      actions.onColor?.();
    } else if (e.key === 'r' || e.key === 'R') {
      actions.onSpin?.();
    } else if (e.key === 'Escape') {
      const isCollapsed = overlay.classList.contains('collapsed');
      setOverlayVisible(isCollapsed);
    }
  });

  updateSelection(null);

  return {
    setOverlayVisible,
    updateCapabilities,
    updateSelection,
    showNotice,
  };
}
