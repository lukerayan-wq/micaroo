/**
 * Main UI controller for Micaroo (PC Receiver + Android Phone Sender).
 */

import {
  buildRoomUrl,
  generateRoomId,
  getLandingUrl,
  isPhoneDevice,
  isVbCableDevice,
  parseRoomIdFromSearch,
  pickPreferredVbCableId
} from './audio-utils.js?v=4';
import {
  canAutoRetry,
  formatConnectionFailure,
  getPhonePadState,
  shouldReconnectOnVisible
} from './connection-state.js?v=5';
import { createMicPipeline, createStreamMonitor } from './audio-pipeline.js?v=3';
import { createMeter } from './meter-ui.js?v=3';
import { createClipRecorder } from './recorder.js?v=3';
import { createReceiverSession, createSenderSession } from './rtc-peer.js?v=12';

const $ = (id) => document.getElementById(id);

const els = {
  modeTabs: $('mode-tabs'),
  modePcBtn: $('mode-pc-btn'),
  modePhoneBtn: $('mode-phone-btn'),
  appBrandLogo: $('app-brand-logo'),
  phoneVisitorCard: $('phone-visitor-card'),
  appCopyLandingBtn: $('app-copy-landing-btn'),
  appShareLandingBtn: $('app-share-landing-btn'),
  pcView: $('pc-view'),
  phoneView: $('phone-view'),

  // PC Step 1 (Check your PC)
  pcStatus: $('pc-status'),
  step1Card: $('step1-card'),
  step1Summary: $('step1-summary'),
  step1SummaryText: $('step1-summary-text'),
  step1Body: $('step1-body'),
  refreshOutputsBtn: $('refresh-outputs-btn'),
  skipStep1Btn: $('skip-step1-btn'),
  outputSelect: $('output-select'),
  routingStatus: $('routing-status'),
  enableAudioBtn: $('enable-audio-btn'),
  testBeepBtn: $('test-beep-btn'),
  pcDiagText: $('pc-diag-text'),
  echoOverride: $('echo-override'),
  echoWarning: $('echo-warning'),
  pcAudioOut: $('pc-audio-out'),

  // PC Step 2 (Connect your phone)
  step2Card: $('step2-card'),
  step2Locked: $('step2-locked'),
  step2Summary: $('step2-summary'),
  step2Body: $('step2-body'),
  pairCard: $('pair-card'),
  showHotspotHelpBtn: $('show-hotspot-help-btn'),
  hotspotHelpCard: $('hotspot-help-card'),
  newQrBtn: $('new-qr-btn'),
  pairedNotice: $('paired-notice'),
  qrContainer: $('qr-container'),
  pairUrlInput: $('pair-url-input'),
  copyUrlBtn: $('copy-url-btn'),

  // PC Step 3 (Choose the mic)
  step3Card: $('step3-card'),
  step3Locked: $('step3-locked'),
  step3Body: $('step3-body'),
  pcMeter: $('pc-meter'),
  pcRecordBtn: $('pc-record-btn'),
  pcPlayback: $('pc-playback'),

  // Phone elements
  phoneStatus: $('phone-status'),
  phoneSubtext: $('phone-subtext'),
  phoneLiveTip: $('phone-live-tip'),
  phoneStopBtn: $('phone-stop-btn'),
  phoneRetryBtn: $('phone-retry-btn'),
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
let pcRoomId = generateRoomId(16);

// Round 2 PC step state
let vbCableReady = false;
let vbCheckClicked = false;
let step1Skipped = false;
let phoneLive = false;
let pcPeerReady = false;
let pcCallActive = false;
let step1Expanded = false;
let step2Expanded = false;

let phoneRoomId = null;
let phonePipeline = null;
let phoneSession = null;
let phoneMuted = false;
let phoneConnectionState = 'idle';
let phoneAutoRetryCount = 0;
let phoneRetryTimer = null;
let phoneWantedActive = false;
let phoneStarting = false;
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

function formatMicError(err) {
  if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
    return 'Chrome blocked the mic. Tap the icon beside the address, then Permissions, then allow Microphone.';
  }
  if (err && err.name === 'NotFoundError') {
    return 'No microphone found on this device.';
  }
  return `Mic error: ${err?.message || 'Could not open microphone.'}`;
}

// --- Round 2 Guided PC Steps ---
function renderPcSteps() {
  const step1Complete = vbCableReady;
  const step2Unlocked = vbCableReady || step1Skipped || phoneLive;

  // Step 1: Check your PC
  els.step1Card.classList.toggle('step-done', step1Complete);
  els.step1Card.classList.toggle('step-active', !step1Complete && !step1Skipped);
  els.step1Card.classList.toggle('step-locked', !step1Complete && step1Skipped && !step1Expanded);
  els.step1Card.classList.toggle('step-expanded', (step1Complete || step1Skipped) && step1Expanded);

  if (step1Complete) {
    els.step1SummaryText.textContent = 'VB-CABLE is ready';
    els.step1Summary.classList.remove('hidden', 'step-summary-neutral');
    els.step1Summary.setAttribute('aria-expanded', String(step1Expanded));
    els.step1Summary.querySelector('.step-edit').textContent = step1Expanded ? 'Hide' : 'Show';
    els.step1Body.classList.toggle('hidden', !step1Expanded);
  } else if (step1Skipped) {
    els.step1SummaryText.textContent = 'Step 1 · Check for VB-CABLE later';
    els.step1Summary.classList.remove('hidden');
    els.step1Summary.classList.add('step-summary-neutral');
    els.step1Summary.setAttribute('aria-expanded', String(step1Expanded));
    els.step1Summary.querySelector('.step-edit').textContent = step1Expanded ? 'Hide' : 'Open';
    els.step1Body.classList.toggle('hidden', !step1Expanded);
  } else {
    els.step1Summary.classList.add('hidden');
    els.step1Body.classList.remove('hidden');
  }

  // Step 2: Connect your phone
  els.step2Card.classList.toggle('step-locked', !step2Unlocked);
  els.step2Card.classList.toggle('step-done', phoneLive);
  els.step2Card.classList.toggle('step-active', step2Unlocked && !phoneLive);
  els.step2Card.classList.toggle('step-expanded', phoneLive && step2Expanded);

  if (!step2Unlocked) {
    els.step2Locked.classList.remove('hidden');
    els.step2Summary.classList.add('hidden');
    els.step2Body.classList.add('hidden');
  } else if (phoneLive) {
    els.step2Locked.classList.add('hidden');
    els.step2Summary.classList.remove('hidden');
    els.step2Summary.setAttribute('aria-expanded', String(step2Expanded));
    els.step2Summary.querySelector('.step-edit').textContent = step2Expanded ? 'Hide' : 'Show';
    els.step2Body.classList.toggle('hidden', !step2Expanded);
    els.pairCard.classList.add('hidden');
    els.pairedNotice.classList.remove('hidden');
  } else {
    els.step2Locked.classList.add('hidden');
    els.step2Summary.classList.add('hidden');
    els.step2Body.classList.remove('hidden');
    els.pairCard.classList.remove('hidden');
    els.pairedNotice.classList.add('hidden');
  }

  // Step 3: Choose the mic in your call app
  els.step3Card.classList.toggle('step-locked', !phoneLive);
  els.step3Card.classList.toggle('step-active', phoneLive);
  els.step3Locked.classList.toggle('hidden', phoneLive);
  els.step3Body.classList.toggle('hidden', !phoneLive);

  // Sync top status bar when no active call/error is being shown
  if (!phoneLive && !pcCallActive) {
    if (!step2Unlocked) {
      setStatus(els.pcStatus, 'Start with Step 1.', 'ready');
    } else if (pcPeerReady) {
      setStatus(els.pcStatus, 'Waiting for your phone to scan the code.', 'ready');
    } else {
      setStatus(els.pcStatus, 'Starting receiver...', 'ready');
    }
  }
}

// --- View Switching ---
function showView(view) {
  const isPhone = view === 'phone';
  document.body.classList.toggle('phone-mode', isPhone);
  if (els.appBrandLogo) {
    els.appBrandLogo.src = isPhone ? './micaroo-logo-on-dark.svg' : './micaroo-logo.svg';
  }
  els.pcView.classList.toggle('hidden', isPhone);
  els.phoneView.classList.toggle('hidden', !isPhone);
  els.modePcBtn.classList.toggle('active', !isPhone);
  els.modePhoneBtn.classList.toggle('active', isPhone);
  els.modePcBtn.setAttribute('aria-pressed', String(!isPhone));
  els.modePhoneBtn.setAttribute('aria-pressed', String(isPhone));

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
      colorDark: '#14213D',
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
  if (requestLabels) {
    vbCheckClicked = true;
  }
  let permissionBlocked = false;
  if (requestLabels && navigator.mediaDevices.getUserMedia) {
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach((t) => t.stop());
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        permissionBlocked = true;
      }
    }
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const outputs = devices.filter((d) => d.kind === 'audiooutput');
  const current = els.outputSelect.value;

  els.outputSelect.innerHTML = '';

  outputs.forEach((dev, index) => {
    const opt = document.createElement('option');
    opt.value = dev.deviceId;
    opt.textContent = dev.label || `Audio Output ${index + 1} (click Check for VB-CABLE)`;
    els.outputSelect.appendChild(opt);
  });

  const vbCableId = pickPreferredVbCableId(outputs);
  if (vbCableId) {
    els.outputSelect.value = vbCableId;
  } else if (current) {
    els.outputSelect.value = current;
  }

  await applyPcOutputRouting();

  if (permissionBlocked) {
    setStatus(
      els.routingStatus,
      'Chrome blocked device names. Click the icon beside the address bar, allow Microphone, then click Check for VB-CABLE again.',
      'error'
    );
  }
}

async function ensurePcAudioPlaying() {
  const selectedOpt = els.outputSelect.options[els.outputSelect.selectedIndex];
  const label = selectedOpt ? selectedOpt.textContent : '';
  const isVbCable = isVbCableDevice(label);

  if (!pcRemoteStream) {
    els.enableAudioBtn.classList.add('hidden');
    if (isVbCable) {
      setStatus(els.routingStatus, 'VB-CABLE is ready', 'connected');
    } else if (vbCheckClicked) {
      setStatus(els.routingStatus, 'VB-CABLE was not found on this PC', 'error');
    } else {
      setStatus(els.routingStatus, 'Click Check for VB-CABLE to detect your virtual cable.', 'ready');
    }
    return;
  }

  try {
    els.pcAudioOut.volume = 1;
    await els.pcAudioOut.play();
    els.enableAudioBtn.classList.add('hidden');
    if (els.pcAudioOut.muted) {
      setStatus(els.routingStatus, 'Output muted — select CABLE Input in Advanced', 'connecting');
    } else if (!phoneLive) {
      setStatus(els.routingStatus, 'Connecting audio path...', 'connecting');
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

  vbCableReady = isVbCable;
  if (vbCableReady) {
    step1Expanded = false;
  }

  if (typeof els.pcAudioOut.setSinkId === 'function' && els.outputSelect.value) {
    try {
      await els.pcAudioOut.setSinkId(els.outputSelect.value);
    } catch (err) {
      setStatus(els.routingStatus, `Output switch failed: ${err.message}`, 'error');
      renderPcSteps();
      return;
    }
  } else if (typeof els.pcAudioOut.setSinkId !== 'function') {
    setStatus(els.routingStatus, 'Use Chrome or Edge on Windows for virtual mic routing.', 'error');
    renderPcSteps();
    return;
  }

  const shouldMute = !isVbCable && !allowSpeakers;
  els.pcAudioOut.muted = shouldMute;
  // Round 2.5: show "Output muted..." only after the user clicked Check for VB-CABLE and it was not found
  els.echoWarning.classList.toggle('hidden', !(shouldMute && vbCheckClicked));

  await ensurePcAudioPlaying();
  renderPcSteps();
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

function showHotspotHelp(visible) {
  if (els.hotspotHelpCard) {
    els.hotspotHelpCard.classList.toggle('hidden', !visible);
  }
}

function resetPcRoom() {
  if (pcSession) {
    pcSession.destroy();
    pcSession = null;
  }
  pcRoomId = generateRoomId(16);
  pcPeerReady = false;
  pcCallActive = false;
  phoneLive = false;
  showHotspotHelp(false);
  initPcReceiver();
}

function initPcReceiver() {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const pairUrl = buildRoomUrl(baseUrl, pcRoomId);
  els.pairUrlInput.value = pairUrl;
  renderQrCode(pairUrl);
  renderPcSteps();

  populateOutputDevices(false).catch(() => {});

  try {
    pcSession = createReceiverSession({
      roomId: pcRoomId,
      onReady: () => {
        pcPeerReady = true;
        renderPcSteps();
      },
      onStatus: (msg, type) => {
        pcCallActive = type !== 'ready';
        setStatus(els.pcStatus, msg, type);
      },
      onStream: async (remoteStream) => {
        pcRemoteStream = remoteStream;
        els.pcAudioOut.srcObject = remoteStream;
        await applyPcOutputRouting();

        if (pcMonitor) pcMonitor.stop();
        pcMonitor = createStreamMonitor(remoteStream, (lvl) => pcMeter.update(lvl));
        els.pcRecordBtn.disabled = false;
      },
      onConnected: () => {
        phoneLive = true;
        pcCallActive = true;
        step2Expanded = false;
        showHotspotHelp(false);
        ensurePcAudioPlaying().catch(() => {});
        renderPcSteps();
      },
      onNetworkBlocked: () => {
        pcCallActive = true;
        showHotspotHelp(true);
        setStatus(els.pcStatus, 'Wi-Fi blocked direct audio — try Windows Mobile Hotspot below.', 'error');
      },
      onDisconnect: ({ networkBlocked = false } = {}) => {
        pcRemoteStream = null;
        phoneLive = false;
        pcCallActive = networkBlocked;
        step2Expanded = false;
        els.pcAudioOut.srcObject = null;
        if (pcMonitor) pcMonitor.stop();
        pcMeter.reset();
        els.pcRecordBtn.disabled = true;
        if (networkBlocked) {
          showHotspotHelp(true);
        }
        ensurePcAudioPlaying().catch(() => {});
        renderPcSteps();
      },
      onDiagnostics: (diag) => {
        if (!els.pcDiagText) return;
        const cands = diag.candidateTypes.length ? diag.candidateTypes.join(', ') : 'none yet';
        els.pcDiagText.textContent = `State: ${diag.connectionState} · ICE: ${diag.iceConnectionState} · Paths: ${cands}`;
      }
    });
  } catch (err) {
    pcCallActive = true;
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
  updateMutePadVisual();
}

function updateMutePadVisual() {
  const mode = els.modePttRadio.checked ? 'ptt' : 'open';
  const hasRoom = Boolean(phoneRoomId && phoneRoomId.length >= 4);
  const pad = getPhonePadState({
    state: phoneConnectionState,
    mode,
    muted: phoneMuted,
    hasRoom
  });

  [els.muteBtn, els.pttBtn].forEach((btn) => {
    btn.classList.toggle('pad-ready', pad.tone === 'ready');
    btn.classList.toggle('pad-live', pad.tone === 'live');
    btn.classList.toggle('pad-muted', pad.tone === 'muted');
    btn.classList.toggle('pad-ptt', pad.tone === 'ptt');
    btn.disabled = !pad.interactive;
    setPadLabel(btn, pad.label);
  });

  const isLive = phoneConnectionState === 'connected';
  const isActive = isLive || phoneConnectionState === 'connecting' || phoneConnectionState === 'weak';
  const isFailed = phoneConnectionState === 'failed';
  const isIdle = phoneConnectionState === 'idle';

  if (els.phoneStatus) {
    els.phoneStatus.classList.toggle('hidden', isIdle && hasRoom);
  }
  if (els.phoneSubtext) {
    els.phoneSubtext.textContent = hasRoom
      ? 'Your PC is ready to connect.'
      : 'Scan the QR code on your PC first.';
    els.phoneSubtext.classList.toggle('hidden', !isIdle);
  }
  if (els.phoneLiveTip) {
    els.phoneLiveTip.classList.toggle('hidden', !isLive);
  }
  if (els.phoneStopBtn) {
    els.phoneStopBtn.classList.toggle('hidden', !isActive);
  }
  if (els.phoneRetryBtn) {
    els.phoneRetryBtn.classList.toggle('hidden', !isFailed);
  }
  if (els.dimScreenBtn) {
    els.dimScreenBtn.classList.toggle('hidden', !isLive);
  }
}

function isPhoneStreamHealthy() {
  if (!phonePipeline || !phonePipeline.rawStream) return false;
  const tracks = phonePipeline.rawStream.getAudioTracks();
  return tracks.length > 0 && tracks.every((t) => t.readyState === 'live');
}

function clearPhoneRetryTimer() {
  if (phoneRetryTimer !== null) {
    clearTimeout(phoneRetryTimer);
    phoneRetryTimer = null;
  }
}

async function startPhoneMic({ isAutoRetry = false } = {}) {
  if (phoneStarting) return;
  clearPhoneRetryTimer();
  if (!isAutoRetry) {
    phoneAutoRetryCount = 0;
  }
  phoneStarting = true;
  try {
    await openPhoneMic();
  } finally {
    phoneStarting = false;
  }
}

async function openPhoneMic() {
  if (!phoneRoomId || phoneRoomId.length < 4) {
    setStatus(els.phoneStatus, 'Scan the QR code on your PC (or open the Copy link) to connect.', 'error');
    return;
  }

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
    phoneConnectionState = 'connecting';
    updateMutePadVisual();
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
    els.dimScreenBtn.disabled = false;
    els.phoneRecordBtn.disabled = false;
    updateMutePadVisual();

    await requestWakeLock();

    phoneSession = createSenderSession({
      roomId: phoneRoomId,
      stream: phonePipeline.outputStream,
      onStatus: (msg, type) => setStatus(els.phoneStatus, msg, type),
      onStateChange: (nextState) => {
        phoneConnectionState = nextState;
        if (nextState === 'connected') {
          phoneAutoRetryCount = 0;
        }
        updateMutePadVisual();
      },
      onFailure: (info) => {
        const canRetry = canAutoRetry({
          wantedActive: phoneWantedActive,
          isVisible: document.visibilityState === 'visible',
          retryCount: phoneAutoRetryCount,
          maxRetries: 2,
          errorType: info.errorType
        });

        if (canRetry) {
          phoneAutoRetryCount += 1;
          phoneConnectionState = 'connecting';
          updateMutePadVisual();
          setStatus(
            els.phoneStatus,
            `Connection dropped — retrying (${phoneAutoRetryCount}/2)...`,
            'connecting'
          );
          const delayMs = phoneAutoRetryCount * 2000;
          phoneRetryTimer = setTimeout(() => {
            if (phoneWantedActive) {
              startPhoneMic({ isAutoRetry: true });
            }
          }, delayMs);
          return;
        }

        const errMsg = formatConnectionFailure(info);
        const hiddenDrop =
          document.visibilityState !== 'visible' &&
          phoneWantedActive &&
          info.errorType !== 'peer-unavailable' &&
          info.errorType !== 'room-busy';
        stopPhoneMic({ failed: true, keepWantedActive: hiddenDrop });
        setStatus(els.phoneStatus, errMsg, 'error');
      }
    });
  } catch (err) {
    stopPhoneMic({ failed: true });
    setStatus(els.phoneStatus, formatMicError(err), 'error');
  }
}

function stopPhoneMic({ failed = false, keepWantedActive = false } = {}) {
  clearPhoneRetryTimer();
  if (!keepWantedActive) {
    phoneWantedActive = false;
  }
  phoneConnectionState = failed ? 'failed' : 'idle';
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
  els.dimScreenBtn.disabled = true;
  els.phoneRecordBtn.disabled = true;
  updateMutePadVisual();
  if (!failed) {
    setStatus(els.phoneStatus, 'Mic stopped. Tap the circle to start again.', 'ready');
  }
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !phoneWantedActive) return;
  await requestWakeLock();
  const needsReconnect = shouldReconnectOnVisible({
    wantedActive: phoneWantedActive,
    streamHealthy: isPhoneStreamHealthy(),
    connectionState: phoneConnectionState
  });
  if (needsReconnect && !phoneReconnecting) {
    phoneReconnecting = true;
    setStatus(els.phoneStatus, 'Reconnecting to PC...', 'connecting');
    try {
      await startPhoneMic({ isAutoRetry: true });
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

els.step1Summary.addEventListener('click', () => {
  step1Expanded = !step1Expanded;
  renderPcSteps();
});

els.step2Summary.addEventListener('click', () => {
  step2Expanded = !step2Expanded;
  renderPcSteps();
});

els.skipStep1Btn.addEventListener('click', () => {
  step1Skipped = true;
  step1Expanded = false;
  renderPcSteps();
});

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

if (els.showHotspotHelpBtn && els.hotspotHelpCard) {
  els.showHotspotHelpBtn.addEventListener('click', () => {
    const isHidden = els.hotspotHelpCard.classList.contains('hidden');
    showHotspotHelp(isHidden);
  });
}

if (els.newQrBtn) {
  els.newQrBtn.addEventListener('click', () => resetPcRoom());
}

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

if (els.phoneStopBtn) {
  els.phoneStopBtn.addEventListener('click', () => stopPhoneMic());
}

if (els.phoneRetryBtn) {
  els.phoneRetryBtn.addEventListener('click', () => startPhoneMic());
}

els.modeOpenRadio.addEventListener('change', syncPhoneControls);
els.modePttRadio.addEventListener('change', syncPhoneControls);

els.muteBtn.addEventListener('click', () => {
  if (phoneConnectionState === 'idle') {
    startPhoneMic();
    return;
  }
  if (!phonePipeline || phoneConnectionState !== 'connected') return;
  phoneMuted = !phoneMuted;
  phonePipeline.setMuted(phoneMuted);
  updateMutePadVisual();
});

const setPtt = (pressed) => {
  if (!phonePipeline || phoneConnectionState !== 'connected') return;
  phonePipeline.setPttPressed(pressed);
  els.pttBtn.classList.toggle('ptt-active', pressed);
  setPadLabel(els.pttBtn, pressed ? 'Talking...' : 'Hold to talk');
};

els.pttBtn.addEventListener('pointerdown', (e) => {
  if (phoneConnectionState === 'idle') {
    e.preventDefault();
    startPhoneMic();
    return;
  }
  if (phoneConnectionState !== 'connected') return;
  e.preventDefault();
  setPtt(true);
});
['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((evt) => {
  els.pttBtn.addEventListener(evt, () => setPtt(false));
});

// Round 3.5: Push-to-Talk keyboard support (Space and Enter)
els.pttBtn.addEventListener('keydown', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  if (e.repeat) {
    e.preventDefault();
    return;
  }
  e.preventDefault();
  if (phoneConnectionState === 'idle') {
    startPhoneMic();
    return;
  }
  setPtt(true);
});
els.pttBtn.addEventListener('keyup', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  setPtt(false);
});

els.dimScreenBtn.addEventListener('click', () => {
  els.dimOverlay.classList.remove('hidden');
  requestWakeLock();
});

els.dimOverlay.addEventListener('click', () => {
  els.dimOverlay.classList.add('hidden');
});

els.dimOverlay.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
    e.preventDefault();
    els.dimOverlay.classList.add('hidden');
  }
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
const incomingRoom = parseRoomIdFromSearch(window.location.hash || window.location.search);
if (incomingRoom) {
  phoneRoomId = incomingRoom;
  showView('phone');
} else if (isPhoneDevice(navigator)) {
  els.pcView.classList.add('hidden');
  els.phoneView.classList.add('hidden');
  if (els.modeTabs) els.modeTabs.classList.add('hidden');
  if (els.phoneVisitorCard) els.phoneVisitorCard.classList.remove('hidden');

  const landingUrl = getLandingUrl(window.location.href);
  if (els.appCopyLandingBtn) {
    els.appCopyLandingBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(landingUrl);
        els.appCopyLandingBtn.textContent = 'Copied!';
        setTimeout(() => {
          els.appCopyLandingBtn.textContent = 'Copy link';
        }, 1500);
      } catch {
        window.prompt('Copy this link:', landingUrl);
      }
    });
  }
  if (els.appShareLandingBtn) {
    if (typeof navigator.share === 'function') {
      els.appShareLandingBtn.addEventListener('click', () => {
        navigator.share({
          title: 'Micaroo',
          text: 'Your mic is already in your pocket.',
          url: landingUrl
        }).catch(() => {});
      });
    } else {
      els.appShareLandingBtn.classList.add('hidden');
    }
  }
} else {
  setStatus(els.phoneStatus, 'Scan the QR code on your PC (or open the Copy link) to connect.', 'ready');
  showView('pc');
}
phoneMeter.setGateMarker(Number(els.gateSlider.value) / 100);
syncPhoneControls();
updateMutePadVisual();
