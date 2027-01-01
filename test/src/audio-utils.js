/**
 * Pure audio math, noise gate, and room pairing utilities.
 * Zero DOM or browser dependencies so Node automated tests run directly.
 */

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a short human-readable room code without confusing characters (0/O, 1/I).
 * @param {number} length
 * @returns {string}
 */
export function generateRoomId(length = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % 32]).join('');
}

/**
 * Builds the phone pairing URL with the room hash fragment (never sent to servers or analytics).
 * @param {string} baseUrl
 * @param {string} roomId
 * @returns {string}
 */
export function buildRoomUrl(baseUrl, roomId) {
  const url = new URL(baseUrl);
  url.hash = `room=${roomId.trim().toUpperCase()}`;
  return url.toString();
}

/**
 * Extracts a normalized room ID from a URL hash or search string (e.g. "#room=AB12CD").
 * @param {string} search
 * @returns {string | null}
 */
export function parseRoomIdFromSearch(search) {
  const params = new URLSearchParams(search.replace(/^[#?]/, ''));
  const raw = params.get('room');
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length >= 4 ? cleaned : null;
}

/**
 * Computes normalized RMS audio level (0.0 to 1.0) from Float32 time-domain samples (-1..1).
 * Applies light boost so normal speech fills the meter clearly.
 * @param {Float32Array | number[]} samples
 * @returns {number}
 */
export function calculateRmsLevel(samples) {
  if (!samples || samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i];
    sumSquares += v * v;
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  return Math.min(1, rms * 2.5);
}

/**
 * Maps a normalized audio level (0..1) into LED meter segments (green -> yellow -> red).
 * @param {number} level
 * @param {number} totalSegments
 * @returns {{ activeCount: number, zone: 'silent' | 'green' | 'yellow' | 'red' }}
 */
export function levelToSegments(level, totalSegments = 16) {
  const clamped = Math.max(0, Math.min(1, level));
  const activeCount = clamped < 0.01 ? 0 : Math.ceil(clamped * totalSegments);
  if (activeCount === 0) {
    return { activeCount: 0, zone: 'silent' };
  }
  const ratio = activeCount / totalSegments;
  if (ratio > 0.8) {
    return { activeCount, zone: 'red' };
  }
  if (ratio > 0.6) {
    return { activeCount, zone: 'yellow' };
  }
  return { activeCount, zone: 'green' };
}

/**
 * Evaluates a noise gate with hold frames to prevent choppy voice cutting.
 * @param {{ level: number, threshold: number, isOpen: boolean, holdFrames: number, currentHold: number }} state
 * @returns {{ isOpen: boolean, currentHold: number }}
 */
export function evaluateNoiseGate({ level, threshold, isOpen, holdFrames = 12, currentHold = 0 }) {
  if (threshold <= 0) {
    return { isOpen: true, currentHold: 0 };
  }
  if (level >= threshold) {
    return { isOpen: true, currentHold: holdFrames };
  }
  if (isOpen && currentHold > 0) {
    return { isOpen: true, currentHold: currentHold - 1 };
  }
  return { isOpen: false, currentHold: 0 };
}

/**
 * Computes effective microphone gain (0 or 1) from mode, mute, push-to-talk, and noise gate.
 * @param {{ mode: 'open' | 'ptt', muted: boolean, pttPressed: boolean, gateOpen: boolean }} state
 * @returns {number}
 */
export function computeEffectiveGain({ mode, muted, pttPressed, gateOpen }) {
  if (mode === 'ptt') {
    return pttPressed && gateOpen ? 1 : 0;
  }
  if (muted) {
    return 0;
  }
  return gateOpen ? 1 : 0;
}

/**
 * Checks whether an audio output device label looks like VB-Cable input.
 * @param {string} label
 * @returns {boolean}
 */
export function isVbCableDevice(label) {
  if (!label) return false;
  const lower = label.toLowerCase();
  return lower.includes('vb-audio virtual cable') || /(^|- )cable input/.test(lower);
}

/**
 * Picks the best VB-Cable output deviceId, preferring the direct standard
 * "CABLE Input" hardware ID over "16ch" or Windows virtual aliases.
 * @param {Array<{ deviceId: string, label: string }>} outputs
 * @returns {string}
 */
export function pickPreferredVbCableId(outputs) {
  if (!Array.isArray(outputs)) return '';
  const nonAlias = outputs.filter(
    (d) =>
      isVbCableDevice(d.label) &&
      d.deviceId !== 'default' &&
      d.deviceId !== 'communications' &&
      !d.label.toLowerCase().startsWith('default -') &&
      !d.label.toLowerCase().startsWith('communications -')
  );
  const standard = nonAlias.find((d) => !d.label.toLowerCase().includes('16ch'));
  if (standard) return standard.deviceId;
  if (nonAlias.length > 0) return nonAlias[0].deviceId;
  const fallback = outputs.find((d) => isVbCableDevice(d.label));
  return fallback ? fallback.deviceId : '';
}

/**
 * Detects whether the visitor is on a mobile phone (Android or iPhone).
 * Checks navigator.userAgentData?.mobile first, falling back to userAgent.
 * @param {{ userAgentData?: { mobile?: boolean }, userAgent?: string }} nav
 * @returns {boolean}
 */
export function isPhoneDevice(nav) {
  if (!nav) return false;
  if (typeof nav.userAgentData?.mobile === 'boolean') {
    return nav.userAgentData.mobile;
  }
  return /Android|iPhone/i.test(nav.userAgent || '');
}

/**
 * Returns the clean landing page URL (stripped of app.html, query, and hash).
 * @param {string} currentHref
 * @returns {string}
 */
export function getLandingUrl(currentHref) {
  return new URL('./', currentHref).href;
}
