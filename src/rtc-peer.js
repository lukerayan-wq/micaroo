/**
 * Thin WebRTC pairing layer powered by PeerJS.
 * PC creates a room peer; Android connects and sends its processed audio stream.
 */

const PEER_PREFIX = 'phonemic-room-';

function getPeerConstructor() {
  if (typeof window === 'undefined' || !window.Peer) {
    throw new Error('PeerJS failed to load. Check your internet connection.');
  }
  return window.Peer;
}

/**
 * Starts the PC receiver session.
 * @param {{ roomId: string, onStatus: (msg: string, type?: string) => void, onStream: (stream: MediaStream) => void, onDisconnect: () => void }} opts
 */
export function createReceiverSession({ roomId, onStatus, onStream, onDisconnect }) {
  const Peer = getPeerConstructor();
  const peerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer(peerId, { debug: 1 });
  let activeCall = null;

  peer.on('open', () => {
    onStatus('Waiting for phone to scan QR code...', 'ready');
  });

  peer.on('call', (call) => {
    if (activeCall) {
      activeCall.close();
    }
    activeCall = call;
    onStatus('Phone connecting...', 'connecting');
    call.answer();

    call.on('stream', (remoteStream) => {
      onStatus('Phone connected — receiving live audio', 'connected');
      onStream(remoteStream);
    });

    call.on('close', () => {
      onStatus('Phone disconnected. Scan QR to reconnect.', 'ready');
      onDisconnect();
    });

    call.on('error', (err) => {
      onStatus(`Call error: ${err.message}`, 'error');
      onDisconnect();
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

/**
 * Starts the Android phone sender session.
 * @param {{ roomId: string, stream: MediaStream, onStatus: (msg: string, type?: string) => void }} opts
 */
export function createSenderSession({ roomId, stream, onStatus }) {
  const Peer = getPeerConstructor();
  const targetPeerId = `${PEER_PREFIX}${roomId}`;
  const peer = new Peer({ debug: 1 });
  let activeCall = null;

  peer.on('open', () => {
    onStatus('Connecting to PC...', 'connecting');
    activeCall = peer.call(targetPeerId, stream);

    if (!activeCall) {
      onStatus('Could not reach PC. Check the room code.', 'error');
      return;
    }

    // PeerJS calls emit connected state on the underlying RTCPeerConnection
    const pc = activeCall.peerConnection;
    if (pc) {
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'connected') {
          onStatus('LIVE — streaming to PC', 'connected');
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          onStatus('Lost connection to PC. Tap Start Mic to retry.', 'error');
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
