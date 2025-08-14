export const safeInfo = (...args: any[]) => { try { console.info(...args); } catch { /* noop */ } };
export const safeWarn = (...args: any[]) => { try { console.warn(...args); } catch { /* noop */ } };
export const safeError = (...args: any[]) => { try { console.error(...args); } catch { /* noop */ } };