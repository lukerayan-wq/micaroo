/**
 * Main UI controller for PhoneMic (PC Receiver + Android Phone Sender).
 */

import {
  buildRoomUrl,
  generateRoomId,
  isVbCableDevice,
  parseRoomIdFromSearch
} from './audio-utils.js';
import { createMicPipeline, createStreamMonitor } from './audio-pipeline.js';
import { createMeter } from './meter-ui.js';
import { createClipRecorder } from './recorder.js';
import { createReceiverSession, createSenderSession } from './rtc-peer.js';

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
let wakeLockSentinel = null;

// --- Status Helpers ---
function setStatus(el, text, type = 'ready') {
  el.textContent = text;
  el.className = `status-pill status-${type}`;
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
      width: 176,
      height: 176,
      colorDark: '#0f172a',
      colorLight: '#ffffff'
    });
  } else {
    els.qrContainer.textContent = 'QR library offline — copy link below';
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
  let vbCableId = '';

  outputs.forEach((dev, index) => {
    const opt = document.createElement('option');
    opt.value = dev.deviceId;
    opt.textContent = dev.label || `Audio Output ${index + 1} (click Refresh to show name)`;
    if (isVbCableDevice(opt.textContent) && !vbCableId) {
      vbCableId = dev.deviceId;
    }
    els.outputSelect.appendChild(opt);
  });

  if (vbCableId) {
    els.outputSelect.value = vbCableId;
  } else if (current) {
    els.outputSelect.value = current;
  }

  await applyPcOutputRouting();
}

async function applyPcOutputRouting() {
  const selectedOpt = els.outputSelect.options[els.outputSelect.selectedIndex];
  const label = selectedOpt ? selectedOpt.textContent : '';
  const isVbCable = isVbCableDevice(label);
  const allowSpeakers = els.echoOverride.checked;

  // Apply setSinkId if supported (Chrome / Edge / Brave)
  if (typeof els.pcAudioOut.setSinkId === 'function' && els.outputSelect.value) {
    try {
      await els.pcAudioOut.setSinkId(els.outputSelect.value);
    } catch (err) {
      setStatus(els.pcStatus, `Output switch failed: ${err.message}`, 'error');
    }
  }

  // Anti-echo safety: mute live output unless VB-Cable is chosen or user overrides
  const shouldMute = !isVbCable && !allowSpeakers;
  els.pcAudioOut.muted = shouldMute;
  els.echoWarning.classList.toggle('hidden', !shouldMute);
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
      onStream: (remoteStream) => {
        pcRemoteStream = remoteStream;
        els.pcAudioOut.srcObject = remoteStream;
        els.pcAudioOut.play().catch(() => {});
        applyPcOutputRouting();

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

async function startPhoneMic() {
  const roomId = els.phoneRoomInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (roomId.length < 4) {
    setStatus(els.phoneStatus, 'Enter a valid room code from your PC.', 'error');
    return;
  }

  try {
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
    els.muteBtn.textContent = 'Mute Mic';
    els.muteBtn.classList.remove('btn-danger');
    els.muteBtn.disabled = false;
    els.pttBtn.disabled = false;
    els.phoneRecordBtn.disabled = false;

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
  els.phoneRecordBtn.disabled = true;
  setStatus(els.phoneStatus, 'Mic stopped. Tap Start Mic to connect.', 'ready');
}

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
      els.copyUrlBtn.textContent = 'Copy Link';
    }, 1500);
  } catch {
    els.pairUrlInput.select();
  }
});

els.outputSelect.addEventListener('change', () => applyPcOutputRouting());
els.echoOverride.addEventListener('change', () => applyPcOutputRouting());
els.refreshOutputsBtn.addEventListener('click', () => populateOutputDevices(true));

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
  els.muteBtn.textContent = phoneMuted ? 'Unmute Mic (Muted)' : 'Mute Mic';
  els.muteBtn.classList.toggle('btn-danger', phoneMuted);
});

// Push-to-Talk touch + pointer support
const setPtt = (pressed) => {
  if (!phonePipeline) return;
  phonePipeline.setPttPressed(pressed);
  els.pttBtn.classList.toggle('ptt-active', pressed);
  els.pttBtn.textContent = pressed ? 'TALKING... (Release to Mute)' : 'HOLD TO TALK';
};

els.pttBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  setPtt(true);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => {
  els.pttBtn.addEventListener(evt, () => setPtt(false));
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
