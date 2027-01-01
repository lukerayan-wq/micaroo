/**
 * Web Audio pipeline for capturing mic input, applying Noise Gate, Mute,
 * Push-to-Talk, and streaming live audio levels to the VU meter.
 */

import {
  calculateRmsLevel,
  computeEffectiveGain,
  evaluateNoiseGate
} from './audio-utils.js';

/**
 * Starts a local microphone processing pipeline.
 * @param {{
 *   noiseSuppression?: boolean,
 *   gateThreshold?: number,
 *   mode?: 'open' | 'ptt',
 *   onLevel?: (info: { level: number, gateOpen: boolean, transmitting: boolean }) => void
 * }} options
 */
export async function createMicPipeline(options = {}) {
  const {
    noiseSuppression = true,
    gateThreshold = 0.08,
    mode = 'open',
    onLevel = () => {}
  } = options;

  const rawStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression,
      autoGainControl: true
    },
    video: false
  });

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  const source = ctx.createMediaStreamSource(rawStream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;

  const gainNode = ctx.createGain();
  gainNode.gain.value = 0;

  const destination = ctx.createMediaStreamDestination();

  source.connect(analyser);
  analyser.connect(gainNode);
  gainNode.connect(destination);

  const sampleBuffer = new Float32Array(analyser.fftSize);

  const state = {
    mode,
    muted: false,
    pttPressed: false,
    gateThreshold,
    gateOpen: true,
    currentHold: 0
  };

  let rafId = null;
  let running = true;

  function tick() {
    if (!running) return;
    analyser.getFloatTimeDomainData(sampleBuffer);
    const level = calculateRmsLevel(sampleBuffer);

    const gate = evaluateNoiseGate({
      level,
      threshold: state.gateThreshold,
      isOpen: state.gateOpen,
      holdFrames: 12,
      currentHold: state.currentHold
    });
    state.gateOpen = gate.isOpen;
    state.currentHold = gate.currentHold;

    const targetGain = computeEffectiveGain({
      mode: state.mode,
      muted: state.muted,
      pttPressed: state.pttPressed,
      gateOpen: state.gateOpen
    });

    // Smooth 15ms ramp avoids harsh clicks when gate or PTT toggles
    gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.015);
    onLevel({ level, gateOpen: state.gateOpen, transmitting: targetGain > 0 });

    rafId = requestAnimationFrame(tick);
  }

  tick();

  return {
    outputStream: destination.stream,
    rawStream,
    setMuted(muted) {
      state.muted = Boolean(muted);
    },
    setMode(newMode) {
      state.mode = newMode === 'ptt' ? 'ptt' : 'open';
    },
    setPttPressed(pressed) {
      state.pttPressed = Boolean(pressed);
    },
    setGateThreshold(threshold) {
      state.gateThreshold = Math.max(0, Math.min(1, Number(threshold) || 0));
    },
    stop() {
      running = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rawStream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    }
  };
}

/**
 * Monitors an incoming MediaStream (on the PC receiver) and reports live audio levels.
 * @param {MediaStream} stream
 * @param {(level: number) => void} onLevel
 */
export function createStreamMonitor(stream, onLevel) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);

  const sampleBuffer = new Float32Array(analyser.fftSize);
  let rafId = null;
  let running = true;

  function tick() {
    if (!running) return;
    analyser.getFloatTimeDomainData(sampleBuffer);
    onLevel(calculateRmsLevel(sampleBuffer));
    rafId = requestAnimationFrame(tick);
  }

  tick();

  return {
    stop() {
      running = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      ctx.close().catch(() => {});
    }
  };
}
