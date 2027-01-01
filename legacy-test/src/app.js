/**
 * Main UI controller for PhoneMic (PC Receiver + Android Phone Sender).
 */

import {
  buildRoomUrl,
  generateRoomId,
  isVbCableDevice,
  parseRoomIdFromSearch,
  pickPreferredVbCableId
} from './audio-utils.js?v=2';
import { createMicPipeline, createStreamMonitor } from './audio-pipeline.js?v=2';
import { createMeter } from './meter-ui.js?v=2';
import { createClipRecorder } from './recorder.js?v=2';
import { createReceiverSession, createSenderSession } from './rtc-peer.js?v=2';

const $ = (id) => document.getElementById(id);

const els = {
  modePcBtn: $('mode-pc-btn'),
  modePhoneBtn: $('mode-phone-btn'),
  pcView: $('pc-view'),
  phoneView: $('phone-view'),

  // PC elements
  pcStatus: $('pc-status'),
  roomCodeDisplay: $('room-code-display'),
  qrContainer: $('qr-container'),
  pairUrlInput: $('pair-url-input'),
  copyUrlBtn: $('copy-url-btn'),
  outputSelect: $('output-select'),
  refreshOutputsBtn: $('refresh-outputs-btn'),
  routingStatus: $('routing-status'),
  enableAudioBtn: $('enable-audio-btn'),
  testBeepBtn: $('test-beep-btn'),
  echoOverride: $('echo-override'),
  echoWarning: $('echo-warning'),
  pcMeter: $('pc-meter'),
  pcAudioOut: $('pc-audio-out'),
  pcRecordBtn: $('pc-record-btn'),
  pcPlayback: $('pc-playback'),

  // Phone elements
  phoneStatus: $('phone-status'),
  phoneRoomInput: $('phone-room-input'),
  phoneStartBtn: $('phone-start-btn'),
  phoneMeter: $('phone-meter'),
  modeOpenRadio: $('mode-open'),
  modePttRadio: $('mode-ptt'),
  muteBtn: $('mute-btn'),
  pttBtn: $('ptt-btn'),
  dimScreenBtn: $('dim-screen-btn'),
  dimOverlay: $('dim-overlay'),
  gateSlider: $('gate-slider'),
  gateValue: $('gate-value'),
  noiseSuppressCheck: $('noise-suppress-check'),
  phoneRecordBtn: $('phone-record-btn'),
  phonePlayback: $('phone-playback')
};

const pcMeter = createMeter(els.pcMeter, 16);
const phoneMeter = createMeter(els.phoneMeter, 16);

let pcSession = null;
let pcMonitor = null;
let pcRemoteStream = null;
let pcRoomId = generateRoomId(6);

let phonePipeline = null;
let phoneSession = null;
let phoneMuted = false;
let phoneWantedActive = false;
let phoneReconnecting = false;
let wakeLockSentinel = null;

// --- Status Helpers ---
function setStatus(el, text, type = 'ready') {
  el.textContent = text;
  el.className = `status-pill status-${type}`;
}

function setPadLabel(btn, text) {
  const label = btn.querySelector('.pad-label');
  if (label) {
    label.textContent = text;
  } else {
    btn.textContent = text;
  }
}

// --- View Switching ---
function showView(view) {
  const isPhone = view === 'phone';
  els.pcView.classList.toggle('hidden', isPhone);
  els.phoneView.classList.toggle('hidden', !isPhone);
  els.modePcBtn.classList.toggle('active', !isPhone);
  els.modePhoneBtn.classList.toggle('active', isPhone);

  if (!isPhone && !pcSession) {
    initPcReceiver();
  }
}

// --- PC RECEIVER ---
function renderQrCode(url) {
  els.qrContainer.innerHTML = '';
  if (typeof window.QRCode === 'function') {
    new window.QRCode(els.qrContainer, {
      text: url,
      width: 152,
      height: 152,
      colorDark: '#0f172a',
      colorLight: '#ffffff'
    });
  } else {
    els.qrContainer.textContent = 'QR offline — copy link';
  }
}

async function populateOutputDevices(requestLabels = false) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    return;
  }
  if (requestLabels && navigator.mediaDevices.getUserMedia) {
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach((t) => t.stop());
    } catch {
      // Safe to ignore if PC has no mic yet
    }
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const outputs = devices.filter((d) => d.kind === 'audiooutput');
  const current = els.outputSelect.value;

  els.outputSelect.innerHTML = '';

  outputs.forEach((dev, index) => {
    const opt = document.createElement('option');
    opt.value = dev.deviceId;
    opt.textContent = dev.label || `Audio Output ${index + 1} (click Refresh)`;
    els.outputSelect.appendChild(opt);
  });

  const vbCableId = pickPreferredVbCableId(outputs);
  if (vbCableId) {
    els.outputSelect.value = vbCableId;
  } else if (current) {
    els.outputSelect.value = current;
  }

  await applyPcOutputRouting();
}

async function ensurePcAudioPlaying() {
  const selectedOpt = els.outputSelect.options[els.outputSelect.selectedIndex];
  const label = selectedOpt ? selectedOpt.textContent : '';
  const isVbCable = isVbCableDevice(label);

  if (!pcRemoteStream) {
    els.enableAudioBtn.classList.add('hidden');
    if (isVbCable) {
      setStatus(els.routingStatus, 'VB-Cable Ready · CABLE Input', 'connected');
    } else {
      setStatus(els.routingStatus, 'VB-Cable not detected · Click Refresh after install', 'connecting');
    }
    return;
  }

  try {
    els.pcAudioOut.volume = 1;
    await els.pcAudioOut.play();
    els.enableAudioBtn.classList.add('hidden');
    if (els.pcAudioOut.muted) {
      setStatus(els.routingStatus, 'Output muted — select CABLE Input in Advanced', 'connecting');
    } else {
      setStatus(els.routingStatus, `Routing LIVE → ${isVbCable ? 'CABLE Input' : label}`, 'connected');
    }
  } catch {
    els.enableAudioBtn.classList.remove('hidden');
    setStatus(els.routingStatus, 'Browser paused audio — click Enable Audio', 'connecting');
  }
}

async function applyPcOutputRouting() {
  const selectedOpt = els.outputSelect.options[els.outputSelect.selectedIndex];
  const label = selectedOpt ? selectedOpt.textContent : '';
  const isVbCable = isVbCableDevice(label);
  const allowSpeakers = els.echoOverride.checked;

  // Apply setSinkId BEFORE play() so audio routes directly to VB-Cable
  if (typeof els.pcAudioOut.setSinkId === 'function' && els.outputSelect.value) {
    try {
      await els.pcAudioOut.setSinkId(els.outputSelect.value);
    } catch (err) {
      setStatus(els.routingStatus, `Output switch failed: ${err.message}`, 'error');
      return;
    }
  } else if (typeof els.pcAudioOut.setSinkId !== 'function') {
    setStatus(els.routingStatus, 'Use Chrome or Edge on Windows for virtual mic routing.', 'error');
    return;
  }

  // Anti-echo safety: mute live output unless VB-Cable is chosen or user overrides
  const shouldMute = !isVbCable && !allowSpeakers;
  els.pcAudioOut.muted = shouldMute;
  els.echoWarning.classList.toggle('hidden', !shouldMute);

  await ensurePcAudioPlaying();
}

async function sendTestBeepToOutput() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const dest = ctx.createMediaStreamDestination();
  osc.frequency.value = 440;
  gain.gain.value = 0.25;
  osc.connect(gain);
  gain.connect(dest);

  const tempAudio = new Audio();
  tempAudio.srcObject = dest.stream;
  if (typeof tempAudio.setSinkId === 'function' && els.outputSelect.value) {
    await tempAudio.setSinkId(els.outputSelect.value);
  }
  osc.start();
  await tempAudio.play();

  els.testBeepBtn.textContent = 'Beeping...';
  els.testBeepBtn.disabled = true;
  setTimeout(() => {
    osc.stop();
    tempAudio.pause();
    tempAudio.srcObject = null;
    ctx.close().catch(() => {});
    els.testBeepBtn.textContent = 'Test Beep';
    els.testBeepBtn.disabled = false;
  }, 900);
}

function initPcReceiver() {
  els.roomCodeDisplay.textContent = pcRoomId;
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const pairUrl = buildRoomUrl(baseUrl, pcRoomId);
  els.pairUrlInput.value = pairUrl;
  renderQrCode(pairUrl);

  populateOutputDevices().catch(() => {});

  try {
    pcSession = createReceiverSession({
      roomId: pcRoomId,
      onStatus: (msg, type) => setStatus(els.pcStatus, msg, type),
      onStream: async (remoteStream) => {
        pcRemoteStream = remoteStream;
        els.pcAudioOut.srcObject = remoteStream;
        await applyPcOutputRouting();

        if (pcMonitor) pcMonitor.stop();
        pcMonitor = createStreamMonitor(remoteStream, (lvl) => pcMeter.update(lvl));
        els.pcRecordBtn.disabled = false;
      },
      onDisconnect: () => {
        pcRemoteStream = null;
        els.pcAudioOut.srcObject = null;
        if (pcMonitor) pcMonitor.stop();
        pcMeter.reset();
        els.pcRecordBtn.disabled = true;
        ensurePcAudioPlaying().catch(() => {});
      }
    });
  } catch (err) {
    setStatus(els.pcStatus, err.message, 'error');
  }
}

const pcRecorder = createClipRecorder({
  maxDurationMs: 8000,
  onStateChange: (recording) => {
    els.pcRecordBtn.textContent = recording ? 'Stop Recording' : 'Record 8s Test Clip';
    els.pcRecordBtn.classList.toggle('btn-danger', recording);
  },
  onComplete: (url) => {
    els.pcPlayback.src = url;
    els.pcPlayback.classList.remove('hidden');
  }
});

// --- ANDROID PHONE SENDER ---
async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
    } catch {
      // Non-fatal if browser denies Wake Lock
    }
  }
}

function releaseWakeLock() {
  if (wakeLockSentinel) {
    wakeLockSentinel.release().catch(() => {});
    wakeLockSentinel = null;
  }
}

function syncPhoneControls() {
  const isPtt = els.modePttRadio.checked;
  els.muteBtn.classList.toggle('hidden', isPtt);
  els.pttBtn.classList.toggle('hidden', !isPtt);
  if (phonePipeline) {
    phonePipeline.setMode(isPtt ? 'ptt' : 'open');
  }
}

function updateMutePadVisual() {
  if (!phonePipeline) {
    els.muteBtn.classList.remove('pad-live', 'pad-muted');
    setPadLabel(els.muteBtn, 'Mic Off');
    return;
  }
  els.muteBtn.classList.toggle('pad-live', !phoneMuted);
  els.muteBtn.classList.toggle('pad-muted', phoneMuted);
  setPadLabel(els.muteBtn, phoneMuted ? 'Muted' : 'Mic Live');
}

function isPhoneStreamHealthy() {
  if (!phonePipeline || !phonePipeline.rawStream) return false;
  const tracks = phonePipeline.rawStream.getAudioTracks();
  return tracks.length > 0 && tracks.every((t) => t.readyState === 'live');
}

async function startPhoneMic() {
  const roomId = els.phoneRoomInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (roomId.length < 4) {
    setStatus(els.phoneStatus, 'Enter a valid room code from your PC.', 'error');
    return;
  }

  // Clean up any stale session before starting fresh
  if (phoneSession) {
    phoneSession.destroy();
    phoneSession = null;
  }
  if (phonePipeline) {
    phonePipeline.stop();
    phonePipeline = null;
  }

  try {
    phoneWantedActive = true;
    setStatus(els.phoneStatus, 'Opening phone microphone...', 'connecting');
    const gateThreshold = Number(els.gateSlider.value) / 100;
    phoneMeter.setGateMarker(gateThreshold);

    phonePipeline = await createMicPipeline({
      noiseSuppression: els.noiseSuppressCheck.checked,
      gateThreshold,
      mode: els.modePttRadio.checked ? 'ptt' : 'open',
      onLevel: ({ level }) => phoneMeter.update(level)
    });

    phoneMuted = false;
    els.muteBtn.disabled = false;
    els.pttBtn.disabled = false;
    els.dimScreenBtn.disabled = false;
    els.phoneRecordBtn.disabled = false;
    updateMutePadVisual();

    await requestWakeLock();

    phoneSession = createSenderSession({
      roomId,
      stream: phonePipeline.outputStream,
      onStatus: (msg, type) => setStatus(els.phoneStatus, msg, type)
    });

    els.phoneStartBtn.textContent = 'Stop Mic';
    els.phoneStartBtn.classList.add('btn-danger');
  } catch (err) {
    setStatus(els.phoneStatus, `Mic error: ${err.message}`, 'error');
    stopPhoneMic();
  }
}

function stopPhoneMic() {
  phoneWantedActive = false;
  els.dimOverlay.classList.add('hidden');
  if (phoneSession) {
    phoneSession.destroy();
    phoneSession = null;
  }
  if (phonePipeline) {
    phonePipeline.stop();
    phonePipeline = null;
  }
  releaseWakeLock();
  phoneMeter.reset();
  els.phoneStartBtn.textContent = 'Start Mic';
  els.phoneStartBtn.classList.remove('btn-danger');
  els.muteBtn.disabled = true;
  els.pttBtn.disabled = true;
  els.dimScreenBtn.disabled = true;
  els.phoneRecordBtn.disabled = true;
  updateMutePadVisual();
  setStatus(els.phoneStatus, 'Mic stopped. Tap Start Mic to connect.', 'ready');
}

// Auto-reconnect & re-acquire Wake Lock when returning to Android Chrome
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !phoneWantedActive) return;
  await requestWakeLock();
  if (!isPhoneStreamHealthy() && !phoneReconnecting) {
    phoneReconnecting = true;
    setStatus(els.phoneStatus, 'Reconnecting mic...', 'connecting');
    try {
      await startPhoneMic();
    } finally {
      phoneReconnecting = false;
    }
  }
});

const phoneRecorder = createClipRecorder({
  maxDurationMs: 8000,
  onStateChange: (recording) => {
    els.phoneRecordBtn.textContent = recording ? 'Stop Recording' : 'Record 8s Test Clip';
    els.phoneRecordBtn.classList.toggle('btn-danger', recording);
  },
  onComplete: (url) => {
    els.phonePlayback.src = url;
    els.phonePlayback.classList.remove('hidden');
  }
});

// --- Event Wiring ---
els.modePcBtn.addEventListener('click', () => showView('pc'));
els.modePhoneBtn.addEventListener('click', () => showView('phone'));

els.copyUrlBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(els.pairUrlInput.value);
    els.copyUrlBtn.textContent = 'Copied!';
    setTimeout(() => {
      els.copyUrlBtn.textContent = 'Copy';
    }, 1500);
  } catch {
    els.pairUrlInput.select();
  }
});

els.outputSelect.addEventListener('change', () => applyPcOutputRouting());
els.echoOverride.addEventListener('change', () => applyPcOutputRouting());
els.refreshOutputsBtn.addEventListener('click', () => populateOutputDevices(true));
els.enableAudioBtn.addEventListener('click', () => ensurePcAudioPlaying());
els.testBeepBtn.addEventListener('click', () => {
  sendTestBeepToOutput().catch((err) => {
    setStatus(els.routingStatus, `Test beep failed: ${err.message}`, 'error');
  });
});

els.pcRecordBtn.addEventListener('click', () => {
  if (pcRecorder.isRecording) {
    pcRecorder.stop();
  } else if (pcRemoteStream) {
    pcRecorder.start(pcRemoteStream);
  }
});

els.phoneStartBtn.addEventListener('click', () => {
  if (phonePipeline) {
    stopPhoneMic();
  } else {
    startPhoneMic();
  }
});

els.modeOpenRadio.addEventListener('change', syncPhoneControls);
els.modePttRadio.addEventListener('change', syncPhoneControls);

els.muteBtn.addEventListener('click', () => {
  if (!phonePipeline) return;
  phoneMuted = !phoneMuted;
  phonePipeline.setMuted(phoneMuted);
  updateMutePadVisual();
});

// Push-to-Talk touch + pointer support
const setPtt = (pressed) => {
  if (!phonePipeline) return;
  phonePipeline.setPttPressed(pressed);
  els.pttBtn.classList.toggle('ptt-active', pressed);
  setPadLabel(els.pttBtn, pressed ? 'Talking...' : 'Hold to Talk');
};

els.pttBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  setPtt(true);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => {
  els.pttBtn.addEventListener(evt, () => setPtt(false));
});

// OLED Dim Screen Mode
els.dimScreenBtn.addEventListener('click', () => {
  els.dimOverlay.classList.remove('hidden');
  requestWakeLock();
});

els.dimOverlay.addEventListener('click', () => {
  els.dimOverlay.classList.add('hidden');
});

els.gateSlider.addEventListener('input', () => {
  const pct = Number(els.gateSlider.value);
  els.gateValue.textContent = pct === 0 ? 'Off' : `${pct}%`;
  const threshold = pct / 100;
  phoneMeter.setGateMarker(threshold);
  if (phonePipeline) {
    phonePipeline.setGateThreshold(threshold);
  }
});

els.phoneRecordBtn.addEventListener('click', () => {
  if (phoneRecorder.isRecording) {
    phoneRecorder.stop();
  } else if (phonePipeline) {
    phoneRecorder.start(phonePipeline.outputStream);
  }
});

// --- Boot ---
const incomingRoom = parseRoomIdFromSearch(window.location.search);
if (incomingRoom) {
  els.phoneRoomInput.value = incomingRoom;
  showView('phone');
} else {
  showView('pc');
}
phoneMeter.setGateMarker(Number(els.gateSlider.value) / 100);
syncPhoneControls();
updateMutePadVisual();
