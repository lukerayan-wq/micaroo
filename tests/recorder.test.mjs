import test from 'node:test';
import assert from 'node:assert/strict';

import { createClipRecorder, pickSupportedMimeType } from '../src/recorder.js';

class FakeMediaRecorder {
  static isTypeSupported(mime) {
    return mime === 'audio/webm;codecs=opus';
  }

  constructor(stream, opts) {
    this.stream = stream;
    this.opts = opts;
    this.state = 'inactive';
    this.ondataavailable = null;
    this.onstop = null;
  }

  start() {
    this.state = 'recording';
  }

  stop() {
    this.state = 'inactive';
    if (this.ondataavailable) {
      this.ondataavailable({ data: new Blob(['fake-audio'], { type: 'audio/webm' }) });
    }
    if (this.onstop) {
      this.onstop();
    }
  }
}

test('pickSupportedMimeType chooses first supported mime type', () => {
  assert.equal(pickSupportedMimeType(FakeMediaRecorder.isTypeSupported), 'audio/webm;codecs=opus');
  assert.equal(pickSupportedMimeType(() => false), '');
});

test('createClipRecorder records, stops, produces playback URL, and cleans up old URLs', () => {
  const states = [];
  const urls = [];
  const revoked = [];
  let counter = 0;

  const rec = createClipRecorder({
    maxDurationMs: 5000,
    RecorderClass: FakeMediaRecorder,
    createObjectURL: () => `blob:test-${++counter}`,
    revokeObjectURL: (u) => revoked.push(u),
    onStateChange: (s) => states.push(s),
    onComplete: (u) => urls.push(u)
  });

  rec.start({ fake: true });
  assert.equal(rec.isRecording, true);
  rec.stop();
  assert.equal(rec.isRecording, false);
  assert.deepEqual(states, [true, false]);
  assert.deepEqual(urls, ['blob:test-1']);

  // Second recording revokes previous URL
  rec.start({ fake: true });
  rec.stop();
  assert.deepEqual(revoked, ['blob:test-1']);
  assert.deepEqual(urls, ['blob:test-1', 'blob:test-2']);

  rec.dispose();
  assert.deepEqual(revoked, ['blob:test-1', 'blob:test-2']);
});
