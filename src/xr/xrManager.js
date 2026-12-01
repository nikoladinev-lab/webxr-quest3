/**
 * WebXR Session & Capability Manager for Meta Quest 3.
 * Demonstrates navigator.xr.isSessionSupported(), requestSession('immersive-vr'),
 * local-floor / bounded-floor reference spaces, optional hand tracking & AR passthrough,
 * and clean session lifecycle handling.
 */
export function createXRManager(renderer, callbacks = {}) {
  let currentSession = null;
  let currentMode = null;
  let activeRefSpaceType = 'local-floor';
  let isTransitioning = false;

  const capabilities = {
    isSecureContext: Boolean(window.isSecureContext),
    hasNavigatorXR: Boolean(typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr),
    vrSupported: false,
    arSupported: false,
    refSpaceSupport: 'Checking…',
    handTrackingNote: 'Probed on VR start (optional)',
    error: null,
  };

  async function checkSupport() {
    capabilities.isSecureContext = Boolean(window.isSecureContext);
    capabilities.hasNavigatorXR = Boolean(typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr);
    capabilities.error = null;

    if (!capabilities.hasNavigatorXR) {
      capabilities.vrSupported = false;
      capabilities.arSupported = false;
      capabilities.refSpaceSupport = capabilities.isSecureContext
        ? 'Unavailable (no WebXR API)'
        : 'Requires HTTPS or localhost';
      capabilities.handTrackingNote = 'Unavailable without WebXR';
      callbacks.onCapabilitiesChange?.({ ...capabilities });
      return { ...capabilities };
    }

    try {
      capabilities.vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch (err) {
      capabilities.vrSupported = false;
      capabilities.error = err?.message || 'Failed checking immersive-vr support';
    }

    // Optional AR check (Quest 3 supports immersive-ar passthrough)
    try {
      capabilities.arSupported = await navigator.xr.isSessionSupported('immersive-ar');
    } catch {
      capabilities.arSupported = false;
    }

    capabilities.refSpaceSupport = capabilities.vrSupported
      ? 'local-floor (bounded-floor optional)'
      : 'Not available on this browser/device';

    capabilities.handTrackingNote = capabilities.vrSupported
      ? 'Optional (enabled if headset supports)'
      : 'Requires WebXR VR headset';

    callbacks.onCapabilitiesChange?.({ ...capabilities });
    return { ...capabilities };
  }

  /**
   * Probes the best available reference space on an active XRSession
   * (bounded-floor preferred when guardian boundary exists, falling back to local-floor / local).
   */
  async function resolveBestReferenceSpace(session) {
    const candidates = ['bounded-floor', 'local-floor', 'local'];
    for (const spaceType of candidates) {
      try {
        await session.requestReferenceSpace(spaceType);
        return spaceType;
      } catch {
        // Try next fallback reference space
      }
    }
    return 'local';
  }

  async function startSession(mode = 'immersive-vr') {
    if (isTransitioning) return;

    if (currentSession) {
      await endSession();
      return;
    }

    if (!capabilities.hasNavigatorXR) {
      throw new Error('WebXR (navigator.xr) is not available in this browser.');
    }

    isTransitioning = true;
    try {
      const sessionInit = {
        requiredFeatures: ['local-floor'],
        optionalFeatures: ['bounded-floor', 'hand-tracking', 'layers'],
      };

      let session;
      try {
        session = await navigator.xr.requestSession(mode, sessionInit);
      } catch (err) {
        // Fallback if local-floor wasn't strictly satisfied by an emulator/browser
        if (err?.name === 'NotSupportedError') {
          session = await navigator.xr.requestSession(mode, {
            optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
          });
        } else {
          throw err;
        }
      }

      currentSession = session;
      currentMode = mode;

      activeRefSpaceType = await resolveBestReferenceSpace(session);
      renderer.xr.setReferenceSpaceType(activeRefSpaceType);

      session.addEventListener('end', handleSessionEnded, { once: true });
      await renderer.xr.setSession(session);

      const enabledFeatures = session.enabledFeatures ? Array.from(session.enabledFeatures) : [];
      const handTrackingActive = enabledFeatures.includes('hand-tracking');

      capabilities.refSpaceSupport = `Active: ${activeRefSpaceType}`;
      capabilities.handTrackingNote = handTrackingActive
        ? 'Enabled (hand-tracking active)'
        : 'Optional (using controllers)';
      callbacks.onCapabilitiesChange?.({ ...capabilities });

      callbacks.onSessionStart?.({
        mode,
        refSpaceType: activeRefSpaceType,
        enabledFeatures,
        handTrackingActive,
        environmentBlendMode: session.environmentBlendMode || 'opaque',
      });
    } finally {
      isTransitioning = false;
    }
  }

  function handleSessionEnded() {
    currentSession = null;
    const endedMode = currentMode;
    currentMode = null;
    activeRefSpaceType = 'local-floor';

    capabilities.refSpaceSupport = capabilities.vrSupported
      ? 'local-floor (bounded-floor optional)'
      : 'Not available';
    callbacks.onCapabilitiesChange?.({ ...capabilities });
    callbacks.onSessionEnd?.({ endedMode });
  }

  async function endSession() {
    if (!currentSession) return;
    try {
      await currentSession.end();
    } catch {
      // Session may already be ending
    }
  }

  if (capabilities.hasNavigatorXR && typeof navigator.xr.addEventListener === 'function') {
    navigator.xr.addEventListener('devicechange', () => {
      checkSupport();
    });
  }

  return {
    checkSupport,
    startVR: () => startSession('immersive-vr'),
    startAR: () => startSession('immersive-ar'),
    endSession,
    isPresenting: () => Boolean(currentSession),
    getMode: () => currentMode,
    getActiveRefSpace: () => activeRefSpaceType,
    getCapabilities: () => ({ ...capabilities }),
  };
}
