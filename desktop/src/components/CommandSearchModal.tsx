import React, { useEffect, useRef, useState } from 'react';
import { Search, X, FileText } from 'lucide-react';
import { api } from '../api';
import type { SearchMode, SearchResult } from '../types';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectResult: (result: SearchResult, allResults: SearchResult[], index: number) => void;
}

export const CommandSearchModal: React.FC<CommandSearchModalProps> = ({
  open,
  onClose,
  onSelectResult,
}) => {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('hybrid');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.search(trimmed, mode, 12);
        setResults(res.results);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(handle);
  }, [query, mode, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-xs pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#12161f] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all notes, PDFs, and handwritten pages..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <div className="flex items-center gap-1 rounded-md bg-white/5 p-0.5">
            {(['hybrid', 'keyword', 'semantic'] as SearchMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                  mode === m ? 'bg-indigo-500 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-white/5">
          {loading && (
            <div className="px-4 py-6 text-center text-xs text-zinc-400">Searching...</div>
          )}
          {!loading && query.trim() && results.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-zinc-500">
              No matching passages found.
            </div>
          )}
          {!loading &&
            results.map((r, idx) => (
              <button
                key={r.chunk_id}
                onClick={() => {
                  onSelectResult(r, results, idx);
                  onClose();
                }}
                className="w-full text-left px-4 py-3 hover:bg-white/5 transition flex items-start gap-3"
              >
                <FileText className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-200 truncate">
                      {r.filename}
                    </span>
                    <span className="text-[11px] text-indigo-300 shrink-0">
                      Page {r.page_number} · {r.score.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400 line-clamp-2">{r.snippet}</p>
                </div>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
};
