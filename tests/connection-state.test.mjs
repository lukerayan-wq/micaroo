import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canAutoRetry,
  classifyCandidateType,
  formatConnectionFailure,
  formatReceiverError,
  getPhonePadState,
  inspectCandidatePairStats,
  shouldReconnectOnVisible
} from '../src/connection-state.js';

test('classifyCandidateType distinguishes host-ip, host-mdns, srflx, and relay without storing IPs', () => {
  assert.equal(classifyCandidateType('candidate:1 1 udp 2122260223 192.168.1.42 54321 typ host'), 'host-ip');
  assert.equal(classifyCandidateType('candidate:2 1 udp 2122260223 abcdef.local 54321 typ host'), 'host-mdns');
  assert.equal(classifyCandidateType('candidate:3 1 udp 1686052607 203.0.113.5 54321 typ srflx raddr 0.0.0.0 rport 0'), 'srflx');
  assert.equal(classifyCandidateType('candidate:4 1 udp 41885439 198.51.100.2 54321 typ relay'), 'relay');
  assert.equal(classifyCandidateType(''), 'unknown');
});

test('inspectCandidatePairStats detects blocked local UDP when checks are sent with zero replies', () => {
  const blocked = inspectCandidatePairStats([
    { type: 'transport', bytesSent: 0 },
    { type: 'candidate-pair', requestsSent: 120, responsesReceived: 0, requestsReceived: 0 },
    { type: 'candidate-pair', requestsSent: 105, responsesReceived: 0, requestsReceived: 0 }
  ]);
  assert.deepEqual(blocked, {
    pairs: 2,
    requestsSent: 225,
    responsesReceived: 0,
    requestsReceived: 0,
    networkBlocked: true
  });

  const healthy = inspectCandidatePairStats([
    { type: 'candidate-pair', requestsSent: 12, responsesReceived: 12, requestsReceived: 10 }
  ]);
  assert.equal(healthy.networkBlocked, false);

  const notStarted = inspectCandidatePairStats([
    { type: 'candidate-pair', requestsSent: 0, responsesReceived: 0, requestsReceived: 0 }
  ]);
  assert.equal(notStarted.networkBlocked, false);
  assert.equal(inspectCandidatePairStats(null).networkBlocked, false);
});

test('getPhonePadState NEVER shows Mic live unless connection state is connected', () => {
  assert.deepEqual(getPhonePadState({ state: 'idle', mode: 'open', muted: false, hasRoom: true }), {
    label: 'Tap to start',
    tone: 'ready',
    interactive: true,
    action: 'start'
  });
  assert.deepEqual(getPhonePadState({ state: 'idle', mode: 'open', muted: false, hasRoom: false }), {
    label: 'Tap to start',
    tone: 'ready',
    interactive: false,
    action: 'none'
  });

  for (const state of ['connecting', 'weak', 'failed']) {
    const pad = getPhonePadState({ state, mode: 'open', muted: false });
    assert.doesNotMatch(pad.label, /mic live/i);
    assert.equal(pad.tone, 'idle');
    assert.equal(pad.interactive, false);
  }

  assert.deepEqual(getPhonePadState({ state: 'failed', mode: 'open', muted: false }), {
    label: 'Not connected',
    tone: 'idle',
    interactive: false,
    action: 'none'
  });
  assert.deepEqual(getPhonePadState({ state: 'connected', mode: 'open', muted: false }), {
    label: 'Mic live. Tap to mute',
    tone: 'live',
    interactive: true,
    action: 'mute'
  });
  assert.deepEqual(getPhonePadState({ state: 'connected', mode: 'open', muted: true }), {
    label: 'Muted. Tap to speak',
    tone: 'muted',
    interactive: true,
    action: 'mute'
  });
  assert.deepEqual(getPhonePadState({ state: 'connected', mode: 'ptt', muted: false }), {
    label: 'Hold to talk',
    tone: 'ptt',
    interactive: true,
    action: 'ptt'
  });
});

test('shouldReconnectOnVisible triggers when peer connection drops even if local mic track stayed live', () => {
  assert.equal(
    shouldReconnectOnVisible({ wantedActive: true, streamHealthy: true, connectionState: 'connected' }),
    false
  );
  assert.equal(
    shouldReconnectOnVisible({ wantedActive: true, streamHealthy: true, connectionState: 'failed' }),
    true
  );
  assert.equal(
    shouldReconnectOnVisible({ wantedActive: true, streamHealthy: true, connectionState: 'weak' }),
    true
  );
  assert.equal(
    shouldReconnectOnVisible({ wantedActive: true, streamHealthy: false, connectionState: 'connected' }),
    true
  );
  assert.equal(
    shouldReconnectOnVisible({ wantedActive: false, streamHealthy: false, connectionState: 'failed' }),
    false
  );
});

test('canAutoRetry bounds retries to visible active sessions and skips terminal errors', () => {
  assert.equal(canAutoRetry({ wantedActive: true, isVisible: true, retryCount: 0, maxRetries: 2 }), true);
  assert.equal(canAutoRetry({ wantedActive: true, isVisible: true, retryCount: 1, maxRetries: 2 }), true);
  assert.equal(canAutoRetry({ wantedActive: true, isVisible: true, retryCount: 2, maxRetries: 2 }), false);
  assert.equal(canAutoRetry({ wantedActive: true, isVisible: false, retryCount: 0, maxRetries: 2 }), false);
  assert.equal(canAutoRetry({ wantedActive: false, isVisible: true, retryCount: 0, maxRetries: 2 }), false);
  assert.equal(
    canAutoRetry({ wantedActive: true, isVisible: true, retryCount: 0, maxRetries: 2, errorType: 'room-busy' }),
    false
  );
  assert.equal(
    canAutoRetry({ wantedActive: true, isVisible: true, retryCount: 0, maxRetries: 2, errorType: 'peer-unavailable' }),
    false
  );
});

test('formatConnectionFailure gives clear guidance for room-busy, peer-unavailable, network, hotspot block, and 10s timeout', () => {
  assert.equal(
    formatConnectionFailure({ errorType: 'room-busy' }),
    'Another phone is already connected to this PC.'
  );
  assert.match(formatConnectionFailure({ errorType: 'peer-unavailable' }), /cannot find your PC/i);
  assert.match(formatConnectionFailure({ errorType: 'network' }), /Check your internet/i);
  assert.match(
    formatConnectionFailure({ networkBlocked: true, candidateTypes: ['host-ip', 'srflx'] }),
    /Windows Mobile Hotspot/i
  );
  assert.match(
    formatConnectionFailure({ timedOut: true, candidateTypes: ['host-mdns', 'srflx'] }),
    /same Wi-Fi.*VPN/i
  );
  assert.match(
    formatConnectionFailure({ errorType: 'failed', candidateTypes: ['host-ip', 'srflx'] }),
    /Tap Try again/i
  );
});

test('formatReceiverError gives plain next steps and never shows raw error codes', () => {
  assert.match(formatReceiverError({ errorType: 'network' }), /refresh this page/);
  assert.match(formatReceiverError({ errorType: 'network', everOpened: true }), /Trying again/);
  assert.match(formatReceiverError({ errorType: 'browser-incompatible' }), /Chrome or Edge/);
  assert.match(formatReceiverError({ errorType: 'unavailable-id' }), /Refresh this page/);
});
