/**
 * Centralized API client for Puffin
 * 
 * This client abstracts all IPC calls to the main process,
 * providing a clean, typed interface for renderer components.
 */

// Event listeners for streaming
type StreamChunkCallback = (chunk: { text?: string }) => void;
type StreamCompleteCallback = () => void;
type StreamErrorCallback = (error: unknown) => void;

// Memory and context types
interface ContextResult {
  id: string;
  text: string;
  metadata?: Record<string, unknown>;
  similarity?: number;
}

interface MemoryStats {
  count: number;
  size: number;
  lastUpdated?: string;
}

interface ContextDebugInfo {
  enabled: boolean;
  dbPath?: string;
  collections?: string[];
  status: 'active' | 'inactive' | 'error';
  error?: string;
}

class ApiClient {
  private chunkListeners: StreamChunkCallback[] = [];
  private completeListeners: StreamCompleteCallback[] = [];
  private errorListeners: StreamErrorCallback[] = [];

  constructor() {
    // Set up event listeners for streaming
    window.api.onChatStreamChunk((chunk: any) => {
      const payload = typeof chunk === 'string' ? { text: chunk } : chunk;
      this.chunkListeners.forEach(listener => listener(payload));
    });

    window.api.onChatStreamComplete(() => {
      this.completeListeners.forEach(listener => listener());
    });

    window.api.onChatStreamError((error: any) => {
      this.errorListeners.forEach(listener => listener(error));
    });
  }

  // Stream event handling
  onStreamChunk(callback: StreamChunkCallback) {
    this.chunkListeners.push(callback);
    return () => {
      this.chunkListeners = this.chunkListeners.filter(c => c !== callback);
    };
  }

  onStreamComplete(callback: StreamCompleteCallback) {
    this.completeListeners.push(callback);
    return () => {
      this.completeListeners = this.completeListeners.filter(c => c !== callback);
    };
  }

  onStreamError(callback: StreamErrorCallback) {
    this.errorListeners.push(callback);
    return () => {
      this.errorListeners = this.errorListeners.filter(c => c !== callback);
    };
  }

  // Memory and context methods
  async searchContext(query: string): Promise<ContextResult[]> {
    const response = await window.api.searchContext(query);
    if (response.success) {
      const d: any = (response as any).data;
      if (Array.isArray(d)) return d as ContextResult[];
      if (d?.items) return d.items as ContextResult[];
      if (d?.results) return d.results as ContextResult[];
    }
    return [];
  }

  async getContextDebugInfo(): Promise<ContextDebugInfo> {
    const result = await window.api.getContextDebugInfo();
    if (result.success && (result as any).data) {
      return (result as any).data as ContextDebugInfo;
    }
    return {
      enabled: false,
      status: 'error',
      error: (result as any)?.error || 'Unknown error'
    };
  }

  async resetMemory(): Promise<boolean> {
    const result = await window.api.resetMemory();
    return result.success;
  }

  async setMemoryEnabled(enabled: boolean): Promise<boolean> {
    const result = await window.api.setMemoryEnabled(enabled);
    return result.success;
  }

  async getMemoryStats(): Promise<MemoryStats> {
    const result = await window.api.getMemoryStats();
    const data: any = (result as any).data;
    if (result.success && data) {
      return {
        count: data.totalItems ?? 0,
        size: data.totalSize ?? 0,
        lastUpdated: data.lastAccess
      };
    }
    return { count: 0, size: 0 };
  }

  async enrichWithMemory(text: string): Promise<string> {
    const result = await window.api.enrichWithMemory(text);
    if (result.success && (result as any).data) {
      return (result as any).data as string;
    }
    return text;
  }

  async addMemorySummary(content: string): Promise<boolean> {
    const result = await window.api.addMemorySummary(content);
    return result.success;
  }

  // Chat methods
  async startStream(params: { 
    message: string;
    model: string;
    temperature?: number;
    maxTokens?: number;
  }) {
    return window.api.startChatStream(params as any);
  }

  async stopStream(id?: string): Promise<boolean> {
    if (!id) return false;
    const result = await window.api.stopChatStream(id);
    return !!result.success;
  }

  async chatOnce(params: { 
    message: string;
    model: string;
    temperature?: number;
    maxTokens?: number;
  }): Promise<string> {
    const response = await window.api.chatWithAI(params as any);
    const data: any = (response as any).data;
    if (response.success && data?.response) {
      return data.response as string;
    }
    throw new Error((response as any)?.error || 'Failed to get AI response');
  }

  // Ollama methods
  async listModels() {
    const response = await window.api.getOllamaModels();
    if (response.success && response.data) {
      return response.data;
    }
    return [];
  }
}

// Export a singleton instance
export const apiClient = new ApiClient();
