import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

export type ContextFileStatus = 'pending' | 'indexing' | 'indexed' | 'failed';

export interface ContextFileItem {
  id: string;              // stable id = sha256
  name: string;
  size: number;
  sha256: string;
  status: ContextFileStatus;
  chunks?: number;
  error?: string;
  content?: string;        // file content for indexing
}

interface ProgressEvent {
  sha256: string;
  status: ContextFileStatus;
  chunks?: number;
  error?: string;
}

interface ContextState {
  files: ContextFileItem[];
  selection: Set<string>;                           // sha256 ids to force include
  isIndexing: boolean;
  queueFiles: (files: File[]) => Promise<void>;
  indexQueued: () => Promise<void>;
  remove: (sha256: string) => Promise<void>;
  search: (query: string, topK: number) => Promise<{ id: string; text: string; score: number; sourceName?: string; sha256?: string; }[]>;
  clearFailed: () => void;
  toggleSelected: (sha256: string) => void;
  isSelected: (sha256: string) => boolean;
}

async function sha256OfFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  // crypto.subtle exists in Chromium renderer with contextIsolation; safe to use
  const hash = await crypto.subtle.digest('SHA-256', buf);
  const bytes = Array.from(new Uint8Array(hash));
  return bytes.map(b => b.toString(16).padStart(2, '0')).join('');
}

function uniqBySha(a: ContextFileItem[]): ContextFileItem[] {
  const seen = new Set<string>();
  const out: ContextFileItem[] = [];
  for (const it of a) {
    if (seen.has(it.sha256)) continue;
    seen.add(it.sha256);
    out.push(it);
  }
  return out;
}

export const useContextStore = create<ContextState>()(devtools((set, get) => ({
  files: [],
  selection: new Set(),
  isIndexing: false,

  queueFiles: async (files: File[]) => {
    const pending: ContextFileItem[] = [];
    for (const f of files) {
      const sha = await sha256OfFile(f);
      // Read file content for small files
      let content: string | undefined;
      if (f.size < 10 * 1024 * 1024) { // Only read files < 10MB into memory
        content = await f.text();
      }
      
      pending.push({
        id: sha,
        name: f.name,
        size: f.size,
        sha256: sha,
        status: 'pending',
        content // Store content for indexing
      });
    }
    set(state => ({ files: uniqBySha([...state.files, ...pending]) }));
  },

  indexQueued: async () => {
    const { files } = get();
    const pending = files.filter(f => f.status === 'pending');
    if (pending.length === 0) return;

    set({ isIndexing: true });

    // Send file metadata and content for indexing
    const items = pending.map(p => ({ 
      name: p.name, 
      sha256: p.sha256, 
      size: p.size,
      content: p.content ?? '' // Include file content
    }));

    try {
      const res = await window.api.context.index({ items });
      if (!res?.success) {
        const msg = res?.error || 'Indexing failed';
        set(state => ({
          isIndexing: false,
          files: state.files.map(f => f.status === 'pending' ? { ...f, status: 'failed', error: msg } : f),
        }));
        return;
      }

      // Mark as indexed with estimated chunk count (could be improved with actual counts from response)
      set(state => ({
        isIndexing: false,
        files: state.files.map(f => {
          if (f.status === 'pending') {
            // Rough estimate: ~800 tokens per chunk, ~4 chars per token
            const estimatedChunks = Math.ceil(((f.content ?? '').length) / (800 * 4)) || 1;
            return { ...f, status: 'indexed', chunks: estimatedChunks };
          }
          return f;
        }),
      }));
    } catch (e: any) {
      const msg = e?.message || 'Indexing error';
      set(state => ({
        isIndexing: false,
        files: state.files.map(f => f.status === 'pending' ? { ...f, status: 'failed', error: msg } : f),
      }));
      return;
    }
  },

  remove: async (sha256: string) => {
    const res = await window.api.context.remove({ sha256 });
    if (!res?.success) {
      set(state => ({
        files: state.files.map(f => f.sha256 === sha256 ? { ...f, status: 'failed', error: res?.error || 'Remove failed' } : f),
      }));
      return;
    }
    set(state => ({ files: state.files.filter(f => f.sha256 !== sha256), selection: new Set([...state.selection].filter(x => x !== sha256)) }));
  },

  search: async (query: string, topK: number) => {
    const res = await window.api.context.search({ query, topK });
    if (!res?.success) return [];
    return res.data?.items || [];
  },

  clearFailed: () => {
    set(state => ({ files: state.files.filter(f => f.status !== 'failed') }));
  },

  toggleSelected: (sha256: string) => {
    const sel = new Set(get().selection);
    if (sel.has(sha256)) sel.delete(sha256); else sel.add(sha256);
    set({ selection: sel });
  },

  isSelected: (sha256: string) => {
    return get().selection.has(sha256);
  },
})));
