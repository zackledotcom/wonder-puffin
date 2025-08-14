type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface JsonFetchOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: unknown; // will be JSON.stringified if provided; otherwise null
  signal?: AbortSignal;
}

function assertHttpUrl(input: string | URL): string {
  const url = typeof input === 'string' ? input : input.toString();
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      throw new Error(`Blocked non-http(s) URL: ${u.protocol}`);
    }
    return u.toString();
  } catch {
    throw new Error('Invalid URL');
  }
}

export async function secureJsonFetch(input: string | URL, options?: JsonFetchOptions): Promise<Response> {
  const url = assertHttpUrl(input);
  const init: RequestInit = {
    method: options?.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    body: options?.body !== undefined ? JSON.stringify(options.body) : null,
    signal: (options?.signal ?? null) as any,
  };
  return fetch(url, init);
}

// Existing Secure API wrapper for IPC calls
// This file intentionally remains minimal for the fetch helper while preserving default export usage elsewhere.
const SecureAPI = {
  // Placeholder methods to avoid breaking imports; actual implementations live in preload IPC
  async readFile(path: string): Promise<{ success: boolean; content?: string; error?: string }> {
    return window.api?.fsReadFile ? (window.api.fsReadFile(path) as any) : { success: false, error: 'fsReadFile not available' } as any;
  },
  async listDirectory(path: string): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.listDirectory ? (window.api.listDirectory(path) as any) : { success: false, error: 'listDirectory not available' } as any;
  },
  async getOllamaModels(): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.getOllamaModels ? window.api.getOllamaModels() : { success: false, error: 'getOllamaModels not available' } as any;
  },
  async chatWithAI(payload: any): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.chatWithAI ? window.api.chatWithAI(payload) : { success: false, error: 'chatWithAI not available' } as any;
  },
  async checkOllamaStatus(): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.checkOllamaStatus ? window.api.checkOllamaStatus() : { success: false, error: 'checkOllamaStatus not available' } as any;
  },
  async checkChromaStatus(): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.checkChromaStatus ? window.api.checkChromaStatus() : { success: false, error: 'checkChromaStatus not available' } as any;
  },
  async getMemoryStats(): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.getMemoryStats ? window.api.getMemoryStats() : { success: false, error: 'getMemoryStats not available' } as any;
  },
  async getSystemHealth(): Promise<{ success: boolean; data?: any; error?: string }> {
    return window.api?.getSystemHealth ? window.api.getSystemHealth() : { success: false, error: 'getSystemHealth not available' } as any;
  },
};

export default SecureAPI;
