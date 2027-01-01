/**
 * Short voice clip recorder for testing mic audio quality and playback.
 * Uses MediaRecorder with safe fallback and automatic max-duration stop.
 */

export function pickSupportedMimeType(isSupportedFn) {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4'
  ];
  if (typeof isSupportedFn !== 'function') return '';
  for (const mime of candidates) {
    if (isSupportedFn(mime)) return mime;
  }
  return '';
}

/**
 * Creates a reusable test clip recorder controller.
 * @param {{
 *   maxDurationMs?: number,
 *   RecorderClass?: typeof MediaRecorder,
 *   createObjectURL?: (blob: Blob) => string,
 *   revokeObjectURL?: (url: string) => void,
 *   onComplete?: (url: string) => void,
 *   onStateChange?: (recording: boolean) => void
 * }} opts
 */
export function createClipRecorder(opts = {}) {
  const {
    maxDurationMs = 8000,
    RecorderClass = typeof MediaRecorder !== 'undefined' ? MediaRecorder : null,
    createObjectURL = (blob) => URL.createObjectURL(blob),
    revokeObjectURL = (url) => URL.revokeObjectURL(url),
    onComplete = () => {},
    onStateChange = () => {}
  } = opts;

  let recorder = null;
  let chunks = [];
  let timerId = null;
  let lastUrl = null;
  let isRecording = false;

  function clearUrl() {
    if (lastUrl) {
      revokeObjectURL(lastUrl);
      lastUrl = null;
    }
  }

  function stop() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (recorder && isRecording) {
      isRecording = false;
      onStateChange(false);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }
  }

  function start(stream) {
    if (!RecorderClass) {
      throw new Error('MediaRecorder is not supported in this browser.');
    }
    if (!stream) {
      throw new Error('No audio stream available to record.');
    }
    if (isRecording) {
      stop();
    }

    clearUrl();
    chunks = [];

    const mimeType = pickSupportedMimeType(RecorderClass.isTypeSupported);
    recorder = mimeType
      ? new RecorderClass(stream, { mimeType })
      : new RecorderClass(stream);

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
      lastUrl = createObjectURL(blob);
      onComplete(lastUrl);
    };

    isRecording = true;
    onStateChange(true);
    recorder.start();

    timerId = setTimeout(() => {
      stop();
    }, maxDurationMs);
  }

  return {
    start,
    stop,
    get isRecording() {
      return isRecording;
    },
    dispose() {
      stop();
      clearUrl();
    }
  };
}
