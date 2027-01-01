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
 * Guarantees "Mic Live" is NEVER shown unless the peer connection is actually connected.
 * @param {{ state: 'idle' | 'connecting' | 'connected' | 'weak' | 'failed', mode: 'open' | 'ptt', muted: boolean }} opts
 * @returns {{ label: string, tone: 'idle' | 'live' | 'muted' | 'ptt', interactive: boolean }}
 */
export function getPhonePadState({ state, mode, muted }) {
  if (state === 'connecting') {
    return { label: 'Connecting...', tone: 'idle', interactive: false };
  }
  if (state === 'weak') {
    return { label: 'Weak signal...', tone: 'idle', interactive: false };
  }
  if (state === 'failed') {
    return { label: 'Not connected', tone: 'idle', interactive: false };
  }
  if (state !== 'connected') {
    return { label: 'Mic Off', tone: 'idle', interactive: false };
  }
  if (mode === 'ptt') {
    return { label: 'Hold to Talk', tone: 'ptt', interactive: true };
  }
  if (muted) {
    return { label: 'Muted', tone: 'muted', interactive: true };
  }
  return { label: 'Mic Live', tone: 'live', interactive: true };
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
 * @param {{ wantedActive: boolean, isVisible: boolean, retryCount: number, maxRetries?: number }} opts
 * @returns {boolean}
 */
export function canAutoRetry({ wantedActive, isVisible, retryCount, maxRetries = 2 }) {
  return Boolean(wantedActive && isVisible && retryCount < maxRetries);
}

/**
 * Returns a plain-English error message based on PeerJS error type or ICE diagnostics.
 * @param {{ errorType?: string, candidateTypes?: string[], timedOut?: boolean }} opts
 * @returns {string}
 */
export function formatConnectionFailure({ errorType = '', candidateTypes = [], timedOut = false } = {}) {
  if (errorType === 'peer-unavailable') {
    return 'We cannot find your PC. Keep Micaroo open on the PC, then scan the code again.';
  }
  if (errorType === 'network' || errorType === 'server-error' || errorType === 'socket-error') {
    return 'Connection problem. Check your internet.';
  }
  const hasHostIp = candidateTypes.includes('host-ip');
  const hasMdnsOrSrflx = candidateTypes.includes('host-mdns') || candidateTypes.includes('srflx');
  if (timedOut || (hasMdnsOrSrflx && !hasHostIp)) {
    return 'Could not connect directly. Your router or Windows Firewall may block Wi-Fi-to-PC traffic. Tap Try again.';
  }
  return 'Lost connection to PC. Tap Try again to reconnect.';
}
