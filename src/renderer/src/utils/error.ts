export function safeErrorMessage(err: unknown, fallback = 'Unknown error'): string {
  if (typeof err === 'string') return err || fallback;
  if (err && typeof err === 'object') {
    const maybeMsg = (err as { message?: unknown }).message;
    if (typeof maybeMsg === 'string' && maybeMsg.length) return maybeMsg;
  }
  try {
    return JSON.stringify(err);
  } catch {
    return fallback;
  }
}

export function assertString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}
