import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildRoomUrl,
  calculateRmsLevel,
  computeEffectiveGain,
  evaluateNoiseGate,
  generateRoomId,
  getLandingUrl,
  isPhoneDevice,
  isVbCableDevice,
  levelToSegments,
  parseRoomIdFromSearch,
  pickPreferredVbCableId
} from '../src/audio-utils.js';

test('generateRoomId produces clean uppercase codes without ambiguous chars', () => {
  const id = generateRoomId(16);
  assert.equal(id.length, 16);
  assert.match(id, /^[A-HJ-NP-Z2-9]{16}$/);
});

test('buildRoomUrl and parseRoomIdFromSearch round-trip cleanly with hash fragment', () => {
  const url = buildRoomUrl('https://example.github.io/micaroo/app.html', 'ab23cd');
  assert.equal(url, 'https://example.github.io/micaroo/app.html#room=AB23CD');
  const parsed = parseRoomIdFromSearch(new URL(url).hash);
  assert.equal(parsed, 'AB23CD');
  assert.equal(parseRoomIdFromSearch('?room=AB23CD'), 'AB23CD');
  assert.equal(parseRoomIdFromSearch('?room=12'), null);
  assert.equal(parseRoomIdFromSearch(''), null);
});

test('calculateRmsLevel handles silence, normal speech, and clamping', () => {
  assert.equal(calculateRmsLevel([]), 0);
  assert.equal(calculateRmsLevel(new Float32Array([0, 0, 0, 0])), 0);
  const speech = calculateRmsLevel(new Float32Array([0.1, -0.1, 0.1, -0.1]));
  assert.ok(speech > 0.2 && speech < 0.3);
  const loud = calculateRmsLevel(new Float32Array([1, -1, 1, -1]));
  assert.equal(loud, 1);
});

test('levelToSegments maps silence, green, yellow, and red zones', () => {
  assert.deepEqual(levelToSegments(0, 16), { activeCount: 0, zone: 'silent' });
  assert.deepEqual(levelToSegments(0.3, 16), { activeCount: 5, zone: 'green' });
  assert.deepEqual(levelToSegments(0.7, 16), { activeCount: 12, zone: 'yellow' });
  assert.deepEqual(levelToSegments(0.95, 16), { activeCount: 16, zone: 'red' });
});

test('evaluateNoiseGate opens on speech, holds smoothly, and closes after hold expires', () => {
  // Threshold 0 is always open
  assert.deepEqual(
    evaluateNoiseGate({ level: 0, threshold: 0, isOpen: false, holdFrames: 2, currentHold: 0 }),
    { isOpen: true, currentHold: 0 }
  );

  // Speech opens gate and loads hold frames
  let state = evaluateNoiseGate({ level: 0.2, threshold: 0.1, isOpen: false, holdFrames: 2, currentHold: 0 });
  assert.deepEqual(state, { isOpen: true, currentHold: 2 });

  // Quiet frame decrements hold while staying open
  state = evaluateNoiseGate({ level: 0.02, threshold: 0.1, ...state, holdFrames: 2 });
  assert.deepEqual(state, { isOpen: true, currentHold: 1 });

  state = evaluateNoiseGate({ level: 0.02, threshold: 0.1, ...state, holdFrames: 2 });
  assert.deepEqual(state, { isOpen: true, currentHold: 0 });

  // Next quiet frame closes gate
  state = evaluateNoiseGate({ level: 0.02, threshold: 0.1, ...state, holdFrames: 2 });
  assert.deepEqual(state, { isOpen: false, currentHold: 0 });
});

test('computeEffectiveGain respects open mic, mute, push-to-talk, and gate', () => {
  assert.equal(computeEffectiveGain({ mode: 'open', muted: false, pttPressed: false, gateOpen: true }), 1);
  assert.equal(computeEffectiveGain({ mode: 'open', muted: true, pttPressed: false, gateOpen: true }), 0);
  assert.equal(computeEffectiveGain({ mode: 'open', muted: false, pttPressed: false, gateOpen: false }), 0);

  assert.equal(computeEffectiveGain({ mode: 'ptt', muted: false, pttPressed: false, gateOpen: true }), 0);
  assert.equal(computeEffectiveGain({ mode: 'ptt', muted: true, pttPressed: true, gateOpen: true }), 1);
  assert.equal(computeEffectiveGain({ mode: 'ptt', muted: false, pttPressed: true, gateOpen: false }), 0);
});

test('isVbCableDevice detects VB-Cable outputs and rejects Voicemeeter', () => {
  assert.equal(isVbCableDevice('CABLE Input (VB-Audio Virtual Cable)'), true);
  assert.equal(isVbCableDevice('Voicemeeter Input (VB-Audio Voicemeeter VAIO)'), false);
  assert.equal(isVbCableDevice('Speakers (Realtek High Definition Audio)'), false);
  assert.equal(isVbCableDevice(''), false);
});

test('pickPreferredVbCableId prefers standard direct CABLE Input over 16ch and aliases', () => {
  const outputs = [
    { deviceId: 'default', label: 'Default - Realtek Digital Output' },
    { deviceId: 'communications', label: 'Communications - CABLE Input (VB-Audio Virtual Cable)' },
    { deviceId: 'hw-16ch', label: 'CABLE In 16ch (VB-Audio Virtual Cable)' },
    { deviceId: 'real-hw-123', label: 'CABLE Input (VB-Audio Virtual Cable)' }
  ];
  assert.equal(pickPreferredVbCableId(outputs), 'real-hw-123');
  assert.equal(
    pickPreferredVbCableId([{ deviceId: 'communications', label: 'Communications - CABLE Input' }]),
    'communications'
  );
  assert.equal(pickPreferredVbCableId([{ deviceId: 'spk-1', label: 'Speakers' }]), '');
});

test('isPhoneDevice checks userAgentData.mobile first and falls back to userAgent', () => {
  assert.equal(isPhoneDevice({ userAgentData: { mobile: true }, userAgent: 'Windows' }), true);
  assert.equal(isPhoneDevice({ userAgentData: { mobile: false }, userAgent: 'Android' }), false);
  assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), true);
  assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' }), true);
  assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), false);
});

test('getLandingUrl strips app.html, query, and room hash', () => {
  assert.equal(
    getLandingUrl('https://lukerayan-wq.github.io/phonemic/app.html#room=SECRET123456'),
    'https://lukerayan-wq.github.io/phonemic/'
  );
  assert.equal(
    getLandingUrl('https://lukerayan-wq.github.io/phonemic/index.html?foo=1'),
    'https://lukerayan-wq.github.io/phonemic/'
  );
});
