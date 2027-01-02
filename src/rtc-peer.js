/**
 * Thin WebRTC pairing layer powered by PeerJS.
 * PC creates a room peer; Android connects and sends its processed audio stream.
 * Uses direct peer-to-peer WebRTC (STUN address discovery only, zero cloud audio relay).
 */

import { classifyCandidateType, formatReceiverError, inspectCandidatePairStats } from './connection-state.js?v=5';

const PEER_PREFIX = 'micaroo-room-';
const PEER_ICE_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

function getPeerConstructor() {
  if (typeof window === 'undefined' || !window.Peer) {
    throw new Error('PeerJS failed to load. Refresh the page and try again.');
  }
  return window.Peer;
}

async function readCandidatePairStats(pc) {
  if (!pc || typeof pc.getStats !== 'function') return null;
  try {
    const report = await pc.getStats();
    if (!report || typeof report.values !== 'function') return null;
    return inspectCandidatePairStats(report.values());
  } catch {
    return null;
  }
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
  onNetworkBlocked = () => {},
  onDiagnostics = () => {}
}) {
  const Peer = getPeerConstructor();
  const peerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer(peerId, { config: PEER_ICE_CONFIG, debug: 1 });
  let activeCall = null;
  let blockCheckTimer = null;
  let everOpened = false;
  let showingPeerError = false;

  function clearBlockCheckTimer() {
    if (blockCheckTimer !== null) {
      clearTimeout(blockCheckTimer);
      blockCheckTimer = null;
    }
  }

  peer.on('open', () => {
    everOpened = true;
    if (showingPeerError && !activeCall) {
      onStatus('Waiting for your phone to scan the code.', 'ready');
    }
    showingPeerError = false;
    onReady();
  });

  peer.on('call', (call) => {
    const live = activeCall?.peerConnection?.connectionState === 'connected';
    if (live) {
      try {
        const rejectConn = peer.connect(call.peer, { metadata: { reason: 'room-busy' } });
        if (rejectConn) {
          rejectConn.on('open', () => {
            rejectConn.send({ type: 'room-busy' });
            setTimeout(() => rejectConn.close(), 250);
          });
          rejectConn.on('error', () => {});
        }
      } catch {
        // Best-effort notice to second phone; first phone stays untouched
      }
      call.close();
      return;
    }
    clearBlockCheckTimer();
    if (activeCall) activeCall.close();
    activeCall = call;
    let everConnected = false;
    let reportedBlocked = false;

    onStatus('Phone connecting...', 'connecting');
    call.answer();

    const pc = call.peerConnection;
    attachIceDiagnostics(pc, onDiagnostics);

    const checkIfNetworkBlocked = async () => {
      if (call !== activeCall || everConnected || reportedBlocked) return;
      const stats = await readCandidatePairStats(pc);
      if (call !== activeCall || everConnected || reportedBlocked) return;
      if (stats && stats.networkBlocked) {
        reportedBlocked = true;
        onNetworkBlocked(stats);
      }
    };

    // After 6s of ICE checking with zero incoming replies, surface hotspot guidance early
    blockCheckTimer = setTimeout(() => {
      checkIfNetworkBlocked();
    }, 6000);

    pc?.addEventListener('connectionstatechange', () => {
      const state = pc.connectionState;
      if (call !== activeCall) return;
      if (state === 'disconnected') onStatus('Phone connection is weak...', 'connecting');
      if (state === 'connected') {
        everConnected = true;
        clearBlockCheckTimer();
        onStatus('Phone connected — receiving live audio', 'connected');
        onConnected();
      }
      if (state === 'failed') {
        clearBlockCheckTimer();
        checkIfNetworkBlocked().finally(() => {
          if (call === activeCall) call.close();
        });
      }
    });

    call.on('stream', (remoteStream) => {
      onStream(remoteStream);
      if (pc?.connectionState === 'connected') {
        everConnected = true;
        clearBlockCheckTimer();
        onStatus('Phone connected — receiving live audio', 'connected');
        onConnected();
      } else {
        onStatus('Phone connecting...', 'connecting');
      }
    });

    call.on('close', () => {
      if (call !== activeCall) return;
      clearBlockCheckTimer();
      const finishClose = () => {
        if (call !== activeCall) return;
        activeCall = null;
        if (reportedBlocked) {
          onStatus('Wi-Fi blocked direct audio — try Windows Mobile Hotspot below.', 'error');
        } else {
          onStatus('Phone disconnected. Scan QR to reconnect.', 'ready');
        }
        onDisconnect({ networkBlocked: reportedBlocked });
      };
      if (!everConnected && !reportedBlocked) {
        checkIfNetworkBlocked().finally(finishClose);
      } else {
        finishClose();
      }
    });

    call.on('error', (err) => {
      if (call !== activeCall) return;
      clearBlockCheckTimer();
      activeCall = null;
      onStatus(`Call error: ${err.message}`, 'error');
      onDisconnect({ networkBlocked: reportedBlocked });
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
    if (err?.type === 'peer-unavailable') return;
    // Live audio does not need the pairing service, so never interrupt a working call
    if (activeCall?.peerConnection?.connectionState === 'connected') return;
    showingPeerError = true;
    onStatus(formatReceiverError({ errorType: err?.type, everOpened }), 'error');
  });

  return {
    destroy() {
      clearBlockCheckTimer();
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
  connectTimeoutMs = 10000,
  onStatus,
  onStateChange = () => {},
  onFailure = () => {},
  onDiagnostics = () => {}
}) {
  const Peer = getPeerConstructor();
  const targetPeerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer({ config: PEER_ICE_CONFIG, debug: 1 });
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

  async function fail({ errorType = '', timedOut = false } = {}) {
    if (destroyed) return;
    clearConnectTimer();
    const pc = activeCall?.peerConnection;
    const stats = await readCandidatePairStats(pc);
    if (destroyed) return;
    setState('failed');
    onFailure({
      errorType,
      timedOut,
      networkBlocked: Boolean(stats?.networkBlocked),
      candidateTypes: getCandidateTypes()
    });
  }

  connectTimer = setTimeout(() => {
    if (currentState !== 'connected') {
      fail({ timedOut: true });
    }
  }, connectTimeoutMs);

  peer.on('connection', (conn) => {
    if (destroyed) return;
    if (conn?.metadata?.reason === 'room-busy') {
      conn.close();
      fail({ errorType: 'room-busy' });
      return;
    }
    conn.on('data', (msg) => {
      if (msg && msg.type === 'room-busy') {
        conn.close();
        fail({ errorType: 'room-busy' });
      }
    });
  });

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
