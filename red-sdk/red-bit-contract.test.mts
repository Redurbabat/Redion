import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRedBitStatus, parseRedBitQueuedJob, parseRedBitJobResult } from './red-bit-contract.mts';

const status = { version: 1, state: 'paused', hasTrack: true, canNext: false, canPrevious: true, controlsLocked: false, hasPlaybackError: false };
const sessionId = 'session_' + 'a'.repeat(64);
const queued = { version: 1, jobId: 'b'.repeat(32), sessionId, expiresAt: 1800000000000, state: 'pending', localConfirmationRequired: true, playbackVerified: false };

test('status is copied, optional fields preserved', () => {
  const input = { ...status, positionSeconds: 0, durationSeconds: 60 };
  const parsed = parseRedBitStatus(input);
  assert.deepEqual(parsed, input);
  assert.notEqual(parsed, input);
});
test('status rejects private and malformed fields', () => {
  for (const input of [null, [], { ...status, title: 'private' }, { ...status, version: 2 }, { ...status, hasTrack: 1 }, { ...status, state: 'unknown' }, { ...status, durationSeconds: Infinity }, { ...status, positionSeconds: -1 }, { ...status, durationSeconds: 86400001 }, { ...status, positionSeconds: undefined }]) {
    assert.throws(() => parseRedBitStatus(input), TypeError);
  }
  const { canNext, ...missing } = status;
  assert.throws(() => parseRedBitStatus(missing), TypeError);
});
test('queued receipt binds the device and does not imply execution', () => {
  assert.deepEqual(parseRedBitQueuedJob(queued, sessionId), queued);
  assert.throws(() => parseRedBitQueuedJob(queued, 'session_' + 'c'.repeat(64)), TypeError);
  for (const input of [{ ...queued, jobId: 'B'.repeat(32) }, { ...queued, expiresAt: 0 }, { ...queued, expiresAt: 1.5 }, { ...queued, playbackVerified: true }, { ...queued, localConfirmationRequired: false }, { ...queued, state: 'completed' }, { ...queued, token: 'synthetic' }]) {
    assert.throws(() => parseRedBitQueuedJob(input, sessionId), TypeError);
  }
});
test('status job accepts completed status and empty pending result', () => {
  const result = { version: 1, state: 'completed', status, playbackVerified: false };
  assert.deepEqual(parseRedBitJobResult(result, 'status'), result);
  for (const state of ['pending', 'claimed', 'cancelled']) {
    const empty = { version: 1, state, status: null, playbackVerified: false };
    assert.deepEqual(parseRedBitJobResult(empty, 'status'), empty);
  }
  for (const input of [{ ...result, status: null }, { ...result, state: 'pending' }, { ...result, state: 'authorized', status: null }, { ...result, playbackVerified: true }, { ...result, status: { ...status, artist: 'private' } }]) {
    assert.throws(() => parseRedBitJobResult(input, 'status'), TypeError);
  }
});
test('transport outcome is only a client receipt, not playback evidence', () => {
  for (const outcome of ['executed', 'failed', 'declined']) {
    const result = { version: 1, state: 'completed', outcome, playbackVerified: false };
    assert.deepEqual(parseRedBitJobResult(result, 'transport'), result);
    assert.throws(() => parseRedBitJobResult(result, 'status'), TypeError);
  }
  for (const state of ['pending', 'claimed', 'authorized', 'cancelled']) {
    const result = { version: 1, state, outcome: null, playbackVerified: false };
    assert.deepEqual(parseRedBitJobResult(result, 'transport'), result);
    assert.throws(() => parseRedBitJobResult({ ...result, outcome: 'executed' }, 'transport'), TypeError);
  }
  assert.throws(() => parseRedBitJobResult({ version: 1, state: 'completed', outcome: null, playbackVerified: false }, 'transport'), TypeError);
});
