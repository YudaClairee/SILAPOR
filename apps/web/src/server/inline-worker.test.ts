import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readWorkerBeat } from '@silapor/shared';
import { isInlineWorkerEnabled, startInlineWorker } from './inline-worker';

describe('isInlineWorkerEnabled', () => {
  it('defaults to false when unset or empty', () => {
    expect(isInlineWorkerEnabled({})).toBe(false);
    expect(isInlineWorkerEnabled({ ENABLE_INLINE_WORKER: '' })).toBe(false);
    expect(isInlineWorkerEnabled({ ENABLE_INLINE_WORKER: 'false' })).toBe(false);
    expect(isInlineWorkerEnabled({ ENABLE_INLINE_WORKER: '0' })).toBe(false);
  });

  it('returns true for true or 1 (case-insensitive)', () => {
    expect(isInlineWorkerEnabled({ ENABLE_INLINE_WORKER: 'true' })).toBe(true);
    expect(isInlineWorkerEnabled({ ENABLE_INLINE_WORKER: 'TRUE' })).toBe(true);
    expect(isInlineWorkerEnabled({ ENABLE_INLINE_WORKER: ' 1 ' })).toBe(true);
  });
});

describe('startInlineWorker', () => {
  let tempDir: string | null = null;

  afterEach(async () => {
    if (tempDir !== null) {
      await rm(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('writes a worker beat and stops cleanly without DATABASE_URL', async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'silapor-inline-worker-'));
    const beatFile = join(tempDir, 'worker-beat.json');

    const handle = await startInlineWorker({
      databaseUrl: '',
      beatFile,
      pollIntervalMs: 10_000,
    });

    const beat = await readWorkerBeat(beatFile);
    expect(beat).not.toBeNull();
    expect(beat?.pid).toBe(process.pid);

    await handle.stop();
  });
});
