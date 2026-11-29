/** Reine Validierung des privaten RED-Bit-MCP-Auftragsprotokolls v1.
 * Keine Netzwerkzugriffe, Freigaben, Wiederholungen oder Wiedergabeaktionen. */
export type RedBitStatusV1 = {
  version: 1; state: 'stopped' | 'buffering' | 'playing' | 'paused';
  hasTrack: boolean; canNext: boolean; canPrevious: boolean;
  controlsLocked: boolean; hasPlaybackError: boolean;
  positionSeconds?: number; durationSeconds?: number;
};
export type RedBitQueuedJob = {
  version: 1; jobId: string; sessionId: string; expiresAt: number;
  state: 'pending'; localConfirmationRequired: true; playbackVerified: false;
};
export type RedBitJobMode = 'status' | 'transport';
type JobState = 'pending' | 'claimed' | 'authorized' | 'completed' | 'cancelled';
export type RedBitJobResult =
  | { version: 1; state: Exclude<JobState, 'authorized'>; status: RedBitStatusV1 | null; playbackVerified: false }
  | { version: 1; state: JobState; outcome: 'executed' | 'failed' | 'declined' | null; playbackVerified: false };

const invalid = (): never => { throw new TypeError('Invalid RED Bit v1 contract'); };
function record(value: unknown, required: string[], optional: string[] = []): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const data = value as Record<string, unknown>;
  if (!required.every(k => Object.hasOwn(data, k)) ||
      Object.keys(data).some(k => !required.includes(k) && !optional.includes(k))) return invalid();
  return data;
}
function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') return invalid();
  return value;
}
function seconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 86400000) return invalid();
  return value;
}
/** Akzeptiert ausschliesslich die begrenzte Statusprojektion des Servers. */
export function parseRedBitStatus(value: unknown): RedBitStatusV1 {
  const data = record(value, ['version', 'state', 'hasTrack', 'canNext', 'canPrevious', 'controlsLocked', 'hasPlaybackError'], ['positionSeconds', 'durationSeconds']);
  const state = data.state;
  if (data.version !== 1 || (state !== 'stopped' && state !== 'buffering' && state !== 'playing' && state !== 'paused')) return invalid();
  const result: RedBitStatusV1 = {
    version: 1, state, hasTrack: flag(data.hasTrack), canNext: flag(data.canNext),
    canPrevious: flag(data.canPrevious), controlsLocked: flag(data.controlsLocked),
    hasPlaybackError: flag(data.hasPlaybackError),
  };
  if (Object.hasOwn(data, 'positionSeconds')) result.positionSeconds = seconds(data.positionSeconds);
  if (Object.hasOwn(data, 'durationSeconds')) result.durationSeconds = seconds(data.durationSeconds);
  return result;
}
/** Ein angenommener Auftrag ist niemals eine ausgeführte Wiedergabeaktion. */
export function parseRedBitQueuedJob(value: unknown, expectedSessionId: string): RedBitQueuedJob {
  const data = record(value, ['version', 'jobId', 'sessionId', 'expiresAt', 'state', 'localConfirmationRequired', 'playbackVerified']);
  const { jobId, sessionId, expiresAt } = data;
  if (data.version !== 1 || typeof jobId !== 'string' || !/^[a-f0-9]{32}$/.test(jobId) ||
      typeof sessionId !== 'string' || !/^session_[a-f0-9]{64}$/.test(sessionId) || sessionId !== expectedSessionId ||
      typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt <= 0 ||
      data.state !== 'pending' || data.localConfirmationRequired !== true || data.playbackVerified !== false) return invalid();
  return { version: 1, jobId, sessionId, expiresAt, state: 'pending', localConfirmationRequired: true, playbackVerified: false };
}
/** Die Auftragsart muss aus dem ursprünglichen Auftrag stammen, nicht aus der Antwort. */
export function parseRedBitJobResult(value: unknown, mode: RedBitJobMode): RedBitJobResult {
  if (mode !== 'status' && mode !== 'transport') return invalid();
  const data = record(value, ['version', 'state', 'playbackVerified', mode === 'status' ? 'status' : 'outcome']);
  const state = data.state;
  if (data.version !== 1 || data.playbackVerified !== false ||
      (state !== 'pending' && state !== 'claimed' && state !== 'authorized' && state !== 'completed' && state !== 'cancelled')) return invalid();
  if (mode === 'status') {
    if (state === 'authorized' || (state !== 'completed' && data.status !== null)) return invalid();
    return { version: 1, state, status: state === 'completed' ? parseRedBitStatus(data.status) : null, playbackVerified: false };
  }
  const outcome = data.outcome;
  if (state === 'completed') {
    if (outcome !== 'executed' && outcome !== 'failed' && outcome !== 'declined') return invalid();
  } else if (outcome !== null) return invalid();
  return { version: 1, state, outcome, playbackVerified: false };
}
