/**
 * Thin WebRTC pairing layer powered by PeerJS.
 * PC creates a room peer; Android connects and sends its processed audio stream.
 * Uses STUN only (no TURN relays) so audio flows directly between devices.
 */

import { classifyCandidateType } from './connection-state.js?v=1';

const DIRECT_ONLY = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

const PEER_PREFIX = 'micaroo-room-';

function getPeerConstructor() {
  if (typeof window === 'undefined' || !window.Peer) {
    throw new Error('PeerJS failed to load. Refresh the page and try again.');
  }
  return window.Peer;
}

function attachIceDiagnostics(pc, onDiagnostics) {
  if (!pc || typeof onDiagnostics !== 'function') return () => [];
  const types = new Set();

  const emit = () => {
    onDiagnostics({
      connectionState: pc.connectionState || 'new',
      iceConnectionState: pc.iceConnectionState || 'new',
      candidateTypes: Array.from(types)
    });
  };

  pc.addEventListener('icecandidate', (evt) => {
    if (evt.candidate && evt.candidate.candidate) {
      const t = classifyCandidateType(evt.candidate.candidate);
      if (t !== 'unknown') types.add(t);
      emit();
    }
  });
  pc.addEventListener('iceconnectionstatechange', emit);
  pc.addEventListener('connectionstatechange', emit);
  emit();

  return () => Array.from(types);
}

/**
 * Starts the PC receiver session.
 */
export function createReceiverSession({
  roomId,
  onReady = () => {},
  onStatus,
  onStream,
  onConnected = () => {},
  onDisconnect,
  onDiagnostics = () => {}
}) {
  const Peer = getPeerConstructor();
  const peerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer(peerId, { debug: 1, config: DIRECT_ONLY });
  let activeCall = null;

  peer.on('open', () => {
    onReady();
  });

  peer.on('call', (call) => {
    const live = activeCall?.peerConnection?.connectionState === 'connected';
    if (live) {
      call.close();
      return;
    }
    if (activeCall) activeCall.close();
    activeCall = call;
    onStatus('Phone connecting...', 'connecting');
    call.answer();

    const pc = call.peerConnection;
    attachIceDiagnostics(pc, onDiagnostics);

    pc?.addEventListener('connectionstatechange', () => {
      const state = pc.connectionState;
      if (call !== activeCall) return;
      if (state === 'disconnected') onStatus('Phone connection is weak...', 'connecting');
      if (state === 'connected') {
        onStatus('Phone connected — receiving live audio', 'connected');
        onConnected();
      }
      if (state === 'failed') call.close();
    });

    call.on('stream', (remoteStream) => {
      onStream(remoteStream);
      if (pc?.connectionState === 'connected') {
        onStatus('Phone connected — receiving live audio', 'connected');
        onConnected();
      } else {
        onStatus('Phone connecting...', 'connecting');
      }
    });

    call.on('close', () => {
      if (call !== activeCall) return;
      activeCall = null;
      onStatus('Phone disconnected. Scan QR to reconnect.', 'ready');
      onDisconnect();
    });

    call.on('error', (err) => {
      if (call !== activeCall) return;
      activeCall = null;
      onStatus(`Call error: ${err.message}`, 'error');
      onDisconnect();
    });
  });

  let retryMs = 1000;
  peer.on('open', () => { retryMs = 1000; });
  peer.on('disconnected', () => {
    if (peer.destroyed) return;
    setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, retryMs);
    retryMs = Math.min(retryMs * 2, 30000);
  });

  peer.on('error', (err) => {
    onStatus(`Connection error: ${err.type || err.message}`, 'error');
  });

  return {
    destroy() {
      if (activeCall) activeCall.close();
      peer.destroy();
    }
  };
}

/**
 * Starts the Android phone sender session with honest connection-state callbacks,
 * a 14-second initial connect timeout, and privacy-safe candidate diagnostics.
 */
export function createSenderSession({
  roomId,
  stream,
  connectTimeoutMs = 14000,
  onStatus,
  onStateChange = () => {},
  onFailure = () => {},
  onDiagnostics = () => {}
}) {
  const Peer = getPeerConstructor();
  const targetPeerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer({ debug: 1, config: DIRECT_ONLY });
  let activeCall = null;
  let destroyed = false;
  let currentState = 'connecting';
  let getCandidateTypes = () => [];
  let connectTimer = null;

  function clearConnectTimer() {
    if (connectTimer !== null) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
  }

  function setState(next) {
    if (destroyed || currentState === next) return;
    currentState = next;
    onStateChange(next);
  }

  function fail({ errorType = '', timedOut = false } = {}) {
    if (destroyed) return;
    clearConnectTimer();
    setState('failed');
    onFailure({
      errorType,
      timedOut,
      candidateTypes: getCandidateTypes()
    });
  }

  connectTimer = setTimeout(() => {
    if (currentState !== 'connected') {
      fail({ timedOut: true });
    }
  }, connectTimeoutMs);

  peer.on('open', () => {
    if (destroyed) return;
    onStatus('Connecting to PC...', 'connecting');
    activeCall = peer.call(targetPeerId, stream);

    if (!activeCall) {
      fail({ errorType: 'peer-unavailable' });
      return;
    }

    const pc = activeCall.peerConnection;
    getCandidateTypes = attachIceDiagnostics(pc, onDiagnostics);

    if (pc) {
      pc.addEventListener('connectionstatechange', () => {
        if (destroyed) return;
        const st = pc.connectionState;
        if (st === 'connected') {
          clearConnectTimer();
          setState('connected');
          onStatus('LIVE — streaming to PC', 'connected');
        } else if (st === 'disconnected') {
          // Transient blip: keep trying to recover instead of failing immediately
          setState('weak');
          onStatus('Connection is weak — trying to recover...', 'connecting');
        } else if (st === 'failed' || st === 'closed') {
          fail({ errorType: st });
        }
      });
    }

    activeCall.on('close', () => {
      if (destroyed) return;
      if (currentState === 'connected' || currentState === 'weak') {
        fail({ errorType: 'closed' });
      }
    });

    activeCall.on('error', (err) => {
      fail({ errorType: err?.type || 'stream-error' });
    });
  });

  peer.on('error', (err) => {
    fail({ errorType: err?.type || 'network' });
  });

  return {
    get state() {
      return currentState;
    },
    isConnected() {
      return !destroyed && currentState === 'connected';
    },
    destroy() {
      destroyed = true;
      clearConnectTimer();
      if (activeCall) activeCall.close();
      peer.destroy();
    }
  };
}
