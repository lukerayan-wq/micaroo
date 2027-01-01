/**
 * Thin WebRTC pairing layer powered by PeerJS.
 * PC creates a room peer; Android connects and sends its processed audio stream.
 * Uses STUN only (no TURN relays) so audio flows directly between devices.
 */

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

/**
 * Starts the PC receiver session.
 * @param {{ roomId: string, onStatus: (msg: string, type?: string) => void, onStream: (stream: MediaStream) => void, onConnected?: () => void, onDisconnect: () => void }} opts
 */
export function createReceiverSession({ roomId, onReady = () => {}, onStatus, onStream, onConnected = () => {}, onDisconnect }) {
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
    call.peerConnection?.addEventListener('connectionstatechange', () => {
      const state = call.peerConnection?.connectionState;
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
      if (call.peerConnection?.connectionState === 'connected') {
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
 * Starts the Android phone sender session.
 * @param {{ roomId: string, stream: MediaStream, onStatus: (msg: string, type?: string) => void }} opts
 */
export function createSenderSession({ roomId, stream, onStatus }) {
  const Peer = getPeerConstructor();
  const targetPeerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer({ debug: 1, config: DIRECT_ONLY });
  let activeCall = null;

  peer.on('open', () => {
    onStatus('Connecting to PC...', 'connecting');
    activeCall = peer.call(targetPeerId, stream);

    if (!activeCall) {
      onStatus('Could not reach PC. Scan the QR code again.', 'error');
      return;
    }

    const pc = activeCall.peerConnection;
    if (pc) {
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'connected') {
          onStatus('LIVE — streaming to PC', 'connected');
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          onStatus('Lost connection to PC. Check that both devices are on the same home Wi-Fi.', 'error');
        }
      });
    } else {
      onStatus('LIVE — streaming to PC', 'connected');
    }

    activeCall.on('close', () => {
      onStatus('Disconnected from PC.', 'ready');
    });

    activeCall.on('error', (err) => {
      onStatus(`Stream error: ${err.message}`, 'error');
    });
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
