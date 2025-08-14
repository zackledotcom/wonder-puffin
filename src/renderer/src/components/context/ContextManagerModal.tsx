import React, { useRef } from 'react';
import { useContextStore } from '@/stores/useContextStore';

type Props = { open: boolean; onClose: () => void; };

export default function ContextManagerModal({ open, onClose }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { files, isIndexing, queueFiles, indexQueued, remove, toggleSelected, isSelected, clearFailed } = useContextStore();

  if (!open) return null;

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    await queueFiles(Array.from(list));
    if (inputRef.current) inputRef.current.value = '';
  };

  const pending = files.filter(f => f.status === 'pending').length;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="absolute right-0 top-0 h-full w-full max-w-3xl bg-background shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="text-lg font-semibold">Context Manager</h2>
          <button className="text-muted-foreground hover:text-foreground" onClick={onClose}>Close</button>
        </div>

        <div className="p-4 flex items-center gap-3">
          <input ref={inputRef} type="file" multiple onChange={onPick} aria-label="Upload files for context" />
          <button
            className="px-3 py-1.5 text-sm rounded border"
            disabled={isIndexing || pending === 0}
            onClick={indexQueued}
          >
            {isIndexing ? 'Indexing…' : `Index ${pending} file(s)`}
          </button>
          <button className="px-3 py-1.5 text-sm rounded border" onClick={clearFailed}>Clear failed</button>
        </div>

        <div className="p-4 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="py-2 pr-2 w-8">Use</th>
                <th className="py-2 pr-2">Name</th>
                <th className="py-2 pr-2">Size</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2 pr-2">Chunks</th>
                <th className="py-2 pr-2 w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map(f => (
                <tr key={f.sha256} className="border-b last:border-0">
                  <td className="py-2 pr-2">
                    <input type="checkbox" checked={isSelected(f.sha256)} onChange={() => toggleSelected(f.sha256)} aria-label={`Select ${f.name}`} />
                  </td>
                  <td className="py-2 pr-2 truncate max-w-[360px]" title={f.name}>{f.name}</td>
                  <td className="py-2 pr-2">{formatBytes(f.size)}</td>
                  <td className="py-2 pr-2">
                    {f.status === 'pending' && <span className="text-muted-foreground">pending</span>}
                    {f.status === 'indexing' && <span>indexing…</span>}
                    {f.status === 'indexed' && <span className="text-green-600">indexed</span>}
                    {f.status === 'failed' && <span className="text-red-600">{f.error || 'failed'}</span>}
                  </td>
                  <td className="py-2 pr-2">{f.chunks ?? '-'}</td>
                  <td className="py-2 pr-2">
                    <button className="px-2 py-1 text-xs rounded border" onClick={() => remove(f.sha256)}>Remove</button>
                  </td>
                </tr>
              ))}
              {files.length === 0 && (
                <tr>
                  <td className="py-8 text-center text-muted-foreground" colSpan={6}>No files added yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
