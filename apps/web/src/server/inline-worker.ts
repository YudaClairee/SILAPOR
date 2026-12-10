// Inline worker for single-container deployments (e.g. Render/Koyeb free tier)
// where running a separate worker process is unavailable.
//
// Activated only when `ENABLE_INLINE_WORKER=true` (or `1`). Default is off so
// multi-process VPS deployments keep using the dedicated `@silapor/worker`.
import { getDb, processOutboxBatch, type DatabaseConnection } from '@silapor/database';
import { createLogger, getRuntimeConfig, recordWorkerBeat } from '@silapor/shared';

const logger = createLogger({ service: 'inline-worker' });

export const DEFAULT_INLINE_WORKER_POLL_MS = 5_000 as const;
export const MIN_INLINE_WORKER_POLL_MS = 500 as const;
const DEFAULT_BATCH_LIMIT = 20 as const;

export interface InlineWorkerOptions {
  readonly pollIntervalMs?: number | undefined;
  readonly batchLimit?: number | undefined;
  readonly databaseUrl?: string | undefined;
  readonly beatFile?: string | undefined;
}

export interface InlineWorkerHandle {
  readonly stop: () => Promise<void>;
}

export function isInlineWorkerEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const raw = env['ENABLE_INLINE_WORKER']?.trim().toLowerCase();
  return raw === 'true' || raw === '1';
}

function resolvePollIntervalMs(explicit?: number): number {
  const raw =
    explicit ??
    (process.env['INLINE_WORKER_POLL_INTERVAL_MS'] !== undefined
      ? Number.parseInt(process.env['INLINE_WORKER_POLL_INTERVAL_MS'], 10)
      : undefined);
  if (raw === undefined || !Number.isFinite(raw)) {
    return DEFAULT_INLINE_WORKER_POLL_MS;
  }
  return Math.max(Math.floor(raw), MIN_INLINE_WORKER_POLL_MS);
}

async function safeBeat(beatFile?: string): Promise<void> {
  try {
    await recordWorkerBeat(beatFile);
  } catch {
    logger.warn('inline worker beat write failed', {
      route: 'web/inlineWorker',
      code: 'WORKER_BEAT_WRITE_FAILED',
    });
  }
}

export async function startInlineWorker(
  options?: InlineWorkerOptions,
): Promise<InlineWorkerHandle> {
  const config = getRuntimeConfig();
  const databaseUrl = options?.databaseUrl ?? config.databaseUrl;
  const pollIntervalMs = resolvePollIntervalMs(options?.pollIntervalMs);
  const batchLimit = options?.batchLimit ?? DEFAULT_BATCH_LIMIT;
  const beatFile = options?.beatFile;

  await safeBeat(beatFile);

  let running = true;
  let sleepTimer: ReturnType<typeof setTimeout> | null = null;
  let wakeSleep: (() => void) | null = null;
  let dbHandle: DatabaseConnection | null = null;

  if (databaseUrl !== undefined && databaseUrl.trim() !== '') {
    dbHandle = getDb(databaseUrl);
  } else {
    logger.warn('inline worker started without DATABASE_URL; outbox loop disabled', {
      route: 'web/inlineWorker',
      result: 'outbox-loop-disabled',
    });
  }

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      wakeSleep = resolve;
      sleepTimer = setTimeout(() => {
        sleepTimer = null;
        wakeSleep = null;
        resolve();
      }, ms);
      if (typeof sleepTimer.unref === 'function') {
        sleepTimer.unref();
      }
    });

  const loopPromise = (async (): Promise<void> => {
    while (running) {
      if (dbHandle !== null) {
        try {
          const batch = await processOutboxBatch(dbHandle.db, { limit: batchLimit });
          if (
            batch.dispatched > 0 ||
            batch.failed > 0 ||
            batch.retried > 0 ||
            batch.skipped > 0
          ) {
            logger.info('inline outbox batch processed', {
              route: 'web/inlineWorker',
              result: `dispatched=${batch.dispatched} retried=${batch.retried} failed=${batch.failed} skipped=${batch.skipped}`,
            });
          }
        } catch (error) {
          logger.warn('inline outbox batch failed; retrying next tick', {
            route: 'web/inlineWorker',
            result: error instanceof Error ? error.message.slice(0, 200) : 'unknown error',
          });
        }
      }
      await safeBeat(beatFile);
      if (!running) {
        break;
      }
      await sleep(pollIntervalMs);
    }
  })();

  logger.info('inline worker started', {
    route: 'web/inlineWorker',
    result: `pollIntervalMs=${pollIntervalMs}`,
  });

  return {
    stop: async () => {
      running = false;
      if (sleepTimer !== null) {
        clearTimeout(sleepTimer);
        sleepTimer = null;
      }
      if (wakeSleep !== null) {
        const wake = wakeSleep;
        wakeSleep = null;
        wake();
      }
      await loopPromise;
      if (dbHandle !== null) {
        await dbHandle.close();
        dbHandle = null;
      }
      logger.info('inline worker stopped', { route: 'web/inlineWorker' });
    },
  };
}
