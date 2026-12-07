import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface ImportRetryOptions {
  retries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const TRANSIENT_IMPORT_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\d]+ failed|ChunkLoadError|NetworkError|Load failed/i;

export function isRetryableDynamicImportError(error: unknown): boolean {
  if (!error) return false;
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error);
  return TRANSIENT_IMPORT_ERROR_RE.test(message);
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Retries transient dynamic module import failures (e.g. cold Vite dev server transform,
 * proxy restart, or momentary network hiccup) with short exponential backoff.
 */
export async function importWithRetry<T>(
  importer: () => Promise<T>,
  options: ImportRetryOptions = {}
): Promise<T> {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 300;
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await importer();
    } catch (err) {
      lastError = err;
      const shouldRetry = attempt < retries && isRetryableDynamicImportError(err);
      if (!shouldRetry) {
        throw err;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt);
      await sleep(delayMs);
    }
  }
  throw lastError;
}

/**
 * Drop-in replacement for React.lazy() that transparently recovers from transient
 * dynamic import fetch errors.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options?: ImportRetryOptions
): LazyExoticComponent<T> {
  return lazy(() => importWithRetry(importer, options));
}
