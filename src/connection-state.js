/**
 * Pure phone connection state machine, reconnect policy, and diagnostic helpers.
 * Zero DOM or browser dependencies so Node automated tests cover every transition.
 */

/**
 * Classifies a WebRTC ICE candidate string into a privacy-safe type label (never stores IPs).
 * @param {string} candidateStr
 * @returns {'host-mdns' | 'host-ip' | 'srflx' | 'relay' | 'unknown'}
 */
export function classifyCandidateType(candidateStr) {
  if (!candidateStr || typeof candidateStr !== 'string') return 'unknown';
  if (candidateStr.includes(' typ relay')) return 'relay';
  if (candidateStr.includes(' typ srflx')) return 'srflx';
  if (candidateStr.includes(' typ host')) {
    return candidateStr.includes('.local') ? 'host-mdns' : 'host-ip';
  }
  return 'unknown';
}

/**
 * Maps real connection state + mode + mute to honest pad UI state.
 * Guarantees "Mic live" is NEVER shown unless the peer connection is actually connected.
 * @param {{ state: 'idle' | 'connecting' | 'connected' | 'weak' | 'failed', mode: 'open' | 'ptt', muted: boolean, hasRoom?: boolean }} opts
 * @returns {{ label: string, tone: 'ready' | 'idle' | 'live' | 'muted' | 'ptt', interactive: boolean, action: 'start' | 'mute' | 'ptt' | 'none' }}
 */
export function getPhonePadState({ state, mode, muted, hasRoom = true }) {
  if (state === 'idle') {
    return {
      label: 'Tap to start',
      tone: 'ready',
      interactive: Boolean(hasRoom),
      action: hasRoom ? 'start' : 'none'
    };
  }
  if (state === 'connecting') {
    return { label: 'Connecting', tone: 'idle', interactive: false, action: 'none' };
  }
  if (state === 'weak') {
    return { label: 'Weak signal...', tone: 'idle', interactive: false, action: 'none' };
  }
  if (state === 'failed') {
    return { label: 'Not connected', tone: 'idle', interactive: false, action: 'none' };
  }
  if (state !== 'connected') {
    return { label: 'Not connected', tone: 'idle', interactive: false, action: 'none' };
  }
  if (mode === 'ptt') {
    return { label: 'Hold to talk', tone: 'ptt', interactive: true, action: 'ptt' };
  }
  if (muted) {
    return { label: 'Muted. Tap to speak', tone: 'muted', interactive: true, action: 'mute' };
  }
  return { label: 'Mic live. Tap to mute', tone: 'live', interactive: true, action: 'mute' };
}

/**
 * Decides whether returning to the phone browser tab should trigger a reconnect.
 * Checks BOTH local mic track health AND WebRTC peer connection state.
 * @param {{ wantedActive: boolean, streamHealthy: boolean, connectionState: string }} opts
 * @returns {boolean}
 */
export function shouldReconnectOnVisible({ wantedActive, streamHealthy, connectionState }) {
  if (!wantedActive) return false;
  return !streamHealthy || connectionState !== 'connected';
}

/**
 * Decides whether the phone should automatically retry after a dropped connection.
 * Never auto-retries when the PC is unavailable or another phone is already connected.
 * @param {{ wantedActive: boolean, isVisible: boolean, retryCount: number, maxRetries?: number, errorType?: string }} opts
 * @returns {boolean}
 */
export function canAutoRetry({ wantedActive, isVisible, retryCount, maxRetries = 2, errorType = '' }) {
  if (errorType === 'peer-unavailable' || errorType === 'room-busy') {
    return false;
  }
  return Boolean(wantedActive && isVisible && retryCount < maxRetries);
}

/**
 * Inspects WebRTC getStats() entries (or plain test objects) to detect when
 * signaling and ICE candidate exchange succeeded, connectivity checks were sent,
 * but zero checks or responses arrived (local router/network UDP block).
 * @param {Iterable<object>|null|undefined} statsEntries
 * @returns {{ pairs: number, requestsSent: number, responsesReceived: number, requestsReceived: number, networkBlocked: boolean }}
 */
export function inspectCandidatePairStats(statsEntries) {
  let pairs = 0;
  let requestsSent = 0;
  let responsesReceived = 0;
  let requestsReceived = 0;

  if (statsEntries && typeof statsEntries[Symbol.iterator] === 'function') {
    for (const entry of statsEntries) {
      if (!entry || entry.type !== 'candidate-pair') continue;
      pairs += 1;
      requestsSent += Number(entry.requestsSent || 0);
      responsesReceived += Number(entry.responsesReceived || 0);
      requestsReceived += Number(entry.requestsReceived || 0);
    }
  }

  return {
    pairs,
    requestsSent,
    responsesReceived,
    requestsReceived,
    networkBlocked: requestsSent > 0 && responsesReceived === 0 && requestsReceived === 0
  };
}

/**
 * Returns a plain-English error message based on PeerJS error type or ICE diagnostics.
 * Distinguishes pairing errors, room-busy refusals, internet errors, and local Wi-Fi blocks.
 * @param {{ errorType?: string, candidateTypes?: string[], timedOut?: boolean, networkBlocked?: boolean }} opts
 * @returns {string}
 */
export function formatConnectionFailure({
  errorType = '',
  candidateTypes = [],
  timedOut = false,
  networkBlocked = false
} = {}) {
  if (errorType === 'room-busy') {
    return 'Another phone is already connected to this PC.';
  }
  if (errorType === 'peer-unavailable') {
    return 'We cannot find your PC. Keep Micaroo open on the PC, then scan the code again.';
  }
  if (errorType === 'network' || errorType === 'server-error' || errorType === 'socket-error') {
    return 'Connection problem. Check your internet.';
  }
  if (networkBlocked) {
    return 'Paired, but your Wi-Fi is blocking direct audio. Connect to your PC\'s Windows Mobile Hotspot (see PC screen) or switch to mobile data.';
  }
  const hasHostIp = candidateTypes.includes('host-ip');
  const hasMdnsOrSrflx = candidateTypes.includes('host-mdns') || candidateTypes.includes('srflx');
  if (timedOut || (hasMdnsOrSrflx && !hasHostIp)) {
    return 'Use the same Wi-Fi on both devices and turn off any VPN.';
  }
  return 'Lost connection to PC. Tap Try again to reconnect.';
}

/**
 * Returns a plain-English PC message for pairing service errors.
 * After the first successful open, the PC retries by itself, so no refresh is needed.
 * @param {{ errorType?: string, everOpened?: boolean }} opts
 * @returns {string}
 */
export function formatReceiverError({ errorType = '', everOpened = false } = {}) {
  if (errorType === 'browser-incompatible') {
    return 'This browser cannot run Micaroo. Use Chrome or Edge on Windows.';
  }
  if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(errorType)) {
    return everOpened
      ? 'Lost contact with the pairing service. Trying again...'
      : 'Cannot reach the pairing service. Check your internet, then refresh this page.';
  }
  return 'Pairing did not work. Refresh this page and try again.';
}
