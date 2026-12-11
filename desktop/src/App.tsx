import React, { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Files,
  FolderKanban,
  Search,
  Sparkles,
  Settings as SettingsIcon,
  Upload,
  FolderUp,
  RefreshCw,
  Trash2,
  FileText,
  Send,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { api } from './api';
import { PDFViewer } from './components/PDFViewer';
import { CommandSearchModal } from './components/CommandSearchModal';
import type {
  AppSettings,
  AppStats,
  CollectionItem,
  DocumentItem,
  RAGResponse,
  SearchMode,
  SearchResult,
} from './types';

type NavTab = 'home' | 'documents' | 'collections' | 'search' | 'assistant' | 'settings';

interface ViewerState {
  documentId: number;
  pageNumber: number;
  resultList?: SearchResult[];
  resultIndex?: number;
}

export default function App() {
  const [tab, setTab] = useState<NavTab>('home');
  const [stats, setStats] = useState<AppStats | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Search tab state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('hybrid');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [filterType, setFilterType] = useState('');
  const [filterCollection, setFilterCollection] = useState<string>('');

  // Assistant tab state
  const [assistantStatus, setAssistantStatus] = useState<{
    provider: string;
    model: string;
    available: boolean;
    message: string;
  } | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{
      role: 'user' | 'assistant';
      content: string;
      rag?: RAGResponse;
      showPassages?: boolean;
    }>
  >([]);

  // Settings tab state
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const refreshData = useCallback(async () => {
    try {
      const [s, d, c] = await Promise.all([
        api.stats(),
        api.listDocuments(),
        api.listCollections(),
      ]);
      setStats(s);
      setDocuments(d.documents);
      setCollections(c.collections);
    } catch {
      // Backend might still be starting
    }
  }, []);

  useEffect(() => {
    void refreshData();
    const id = setInterval(() => void refreshData(), 4000);
    return () => clearInterval(id);
  }, [refreshData]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (tab === 'assistant') {
      api.assistantStatus().then(setAssistantStatus).catch(() => {});
    }
    if (tab === 'settings') {
      api.getSettings().then(setSettings).catch(() => {});
    }
  }, [tab]);

  const handleImportFilesDialog = async () => {
    if (window.recallAPI) {
      const paths = await window.recallAPI.openFileDialog();
      if (paths.length > 0) {
        const res = await api.importPaths(paths, selectedCollectionId);
        showToast(
          `Imported ${res.imported.length} file(s), skipped ${res.skipped_duplicates.length} duplicate(s).`
        );
        void refreshData();
      }
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = '.pdf,.png,.jpg,.jpeg';
      input.onchange = async () => {
        if (input.files && input.files.length > 0) {
          const res = await api.importFiles(input.files, selectedCollectionId);
          showToast(
            `Imported ${res.imported.length} file(s), skipped ${res.skipped_duplicates.length} duplicate(s).`
          );
          void refreshData();
        }
      };
      input.click();
    }
  };

  const handleImportFolderDialog = async () => {
    if (!window.recallAPI) {
      showToast('Folder dialog is available in the Electron desktop app.');
      return;
    }
    const paths = await window.recallAPI.openFolderDialog();
    if (paths.length > 0) {
      const res = await api.importPaths(paths, selectedCollectionId);
      showToast(
        `Imported ${res.imported.length} file(s) from folder, skipped ${res.skipped_duplicates.length} duplicate(s).`
      );
      void refreshData();
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const res = await api.importFiles(e.dataTransfer.files, selectedCollectionId);
      showToast(
        `Imported ${res.imported.length} file(s), skipped ${res.skipped_duplicates.length} duplicate(s).`
      );
      void refreshData();
    }
  };

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await api.search(searchQuery.trim(), searchMode, 30, {
        file_type: filterType || undefined,
        collection_id: filterCollection ? Number(filterCollection) : undefined,
      });
      setSearchResults(res.results);
    } finally {
      setSearching(false);
    }
  };

  const sendChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = chatInput.trim();
    if (!q || chatLoading) return;
    setChatInput('');
    const history = chatMessages.map((m) => ({ role: m.role, content: m.content }));
    setChatMessages((prev) => [...prev, { role: 'user', content: q }]);
    setChatLoading(true);
    try {
      const rag = await api.askAssistant(q, history);
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: rag.answer, rag, showPassages: false },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Error: ${err instanceof Error ? err.message : String(err)}`,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const openSearchResult = (res: SearchResult, list: SearchResult[], index: number) => {
    setViewer({
      documentId: res.document_id,
      pageNumber: res.page_number,
      resultList: list,
      resultIndex: index,
    });
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
            <CheckCircle2 className="h-3 w-3" /> Completed
          </span>
        );
      case 'processing':
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
            <Clock className="h-3 w-3 animate-spin" /> {status}
          </span>
        );
      case 'failed':
      case 'needs_attention':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
            <AlertCircle className="h-3 w-3" /> {status.replace('_', ' ')}
          </span>
        );
      default:
        return <span className="text-xs text-zinc-400">{status}</span>;
    }
  };

  const activeSearchResult =
    viewer?.resultList && viewer.resultIndex !== undefined
      ? viewer.resultList[viewer.resultIndex]
      : undefined;

  return (
    <div
      className="flex h-screen w-screen overflow-hidden bg-[#0b0d11] text-zinc-100"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-white/10 bg-[#0e1117] flex flex-col">
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-indigo-500 flex items-center justify-center font-bold text-sm text-white">
              R
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight">Recall</div>
              <div className="text-[11px] text-zinc-500">Knowledge Engine</div>
            </div>
          </div>
        </div>

        <div className="p-3">
          <button
            onClick={() => setCmdOpen(true)}
            className="w-full flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-400 hover:border-white/20 hover:text-zinc-200 transition"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" /> Quick Search
            </span>
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
              Ctrl+K
            </kbd>
          </button>
        </div>

        <nav className="flex-1 px-2 space-y-0.5">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'documents', label: 'All Documents', icon: Files },
              { id: 'collections', label: 'Collections', icon: FolderKanban },
              { id: 'search', label: 'Search', icon: Search },
              { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
              { id: 'settings', label: 'Settings', icon: SettingsIcon },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                tab === id
                  ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/20'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3 text-[11px] text-zinc-400 space-y-1">
          <div className="flex justify-between">
            <span>Documents</span>
            <span className="text-zinc-200 font-medium">{stats?.total_documents ?? 0}</span>
          </div>
          <div className="flex justify-between">
            <span>Indexed Pages</span>
            <span className="text-zinc-200 font-medium">
              {stats?.indexed_pages ?? 0} / {stats?.total_pages ?? 0}
            </span>
          </div>
          {(stats?.processing_count ?? 0) > 0 && (
            <div className="text-indigo-300 flex items-center gap-1.5 pt-1">
              <Clock className="h-3 w-3 animate-spin" />
              Processing {stats?.processing_count} job(s)...
            </div>
          )}
        </div>
      </aside>

      {/* Main Content + Optional Split PDF Viewer */}
      <main className="flex-1 flex min-w-0">
        <div className={`flex-1 overflow-y-auto p-6 ${viewer ? 'max-w-[48%]' : ''}`}>
          {tab === 'home' && (
            <div className="space-y-6 max-w-5xl">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Knowledge Base</h1>
                  <p className="text-xs text-zinc-400 mt-1">
                    Import PDFs, scanned notes, and handwritten images to search and cite exact pages.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleImportFilesDialog}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-400 transition"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import Files
                  </button>
                  <button
                    onClick={handleImportFolderDialog}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 transition"
                  >
                    <FolderUp className="h-3.5 w-3.5" /> Import Folder
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total Documents', value: stats?.total_documents ?? 0 },
                  { label: 'Total Pages', value: stats?.total_pages ?? 0 },
                  { label: 'Indexed Pages', value: stats?.indexed_pages ?? 0 },
                  { label: 'Processing', value: stats?.processing_count ?? 0 },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-white/10 bg-[#12161f] p-4"
                  >
                    <div className="text-[11px] text-zinc-400">{card.label}</div>
                    <div className="text-2xl font-semibold mt-1 tabular-nums">{card.value}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-white/10 bg-[#12161f] p-4">
                <h2 className="text-sm font-medium mb-3">Recently Imported Documents</h2>
                {documents.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-500">
                    Drag & drop PDFs or handwritten note images anywhere, or click Import Files.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {documents.slice(0, 8).map((doc) => (
                      <div
                        key={doc.id}
                        onClick={() => setViewer({ documentId: doc.id, pageNumber: 1 })}
                        className="py-2.5 flex items-center justify-between hover:bg-white/[0.03] px-2 rounded cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="h-4 w-4 text-indigo-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{doc.filename}</div>
                            <div className="text-[11px] text-zinc-500">
                              {doc.fileType.toUpperCase()} · {doc.pagesProcessed}/{doc.pageCount || '?'} pages
                            </div>
                          </div>
                        </div>
                        {statusBadge(doc.processingStatus)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'documents' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-lg font-semibold">All Documents</h1>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleImportFilesDialog}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-400"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import Files
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#12161f] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/[0.02] text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Filename</th>
                      <th className="px-4 py-2.5 font-medium">Type</th>
                      <th className="px-4 py-2.5 font-medium">Pages</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {documents.map((doc) => (
                      <tr
                        key={doc.id}
                        className="hover:bg-white/[0.03] cursor-pointer"
                        onClick={() => setViewer({ documentId: doc.id, pageNumber: 1 })}
                      >
                        <td className="px-4 py-2.5 font-medium text-zinc-200">{doc.filename}</td>
                        <td className="px-4 py-2.5 uppercase text-zinc-400">{doc.fileType}</td>
                        <td className="px-4 py-2.5 text-zinc-400 tabular-nums">
                          {doc.pagesProcessed}/{doc.pageCount || '?'}
                        </td>
                        <td className="px-4 py-2.5">{statusBadge(doc.processingStatus)}</td>
                        <td
                          className="px-4 py-2.5 text-right space-x-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => api.reprocessDocument(doc.id).then(refreshData)}
                            title="Reprocess"
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => api.deleteDocument(doc.id).then(refreshData)}
                            title="Delete"
                            className="rounded p-1 text-zinc-400 hover:bg-red-500/20 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'collections' && (
            <div className="space-y-4 max-w-3xl">
              <h1 className="text-lg font-semibold">Collections</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCollectionName.trim()) return;
                  await api.createCollection(newCollectionName.trim());
                  setNewCollectionName('');
                  void refreshData();
                }}
                className="flex gap-2"
              >
                <input
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="New collection name..."
                  className="flex-1 rounded-lg border border-white/10 bg-[#12161f] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
                >
                  Create
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {collections.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => {
                      setSelectedCollectionId(c.id === selectedCollectionId ? null : c.id);
                    }}
                    className={`rounded-xl border p-4 cursor-pointer transition ${
                      selectedCollectionId === c.id
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-white/10 bg-[#12161f] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{c.name}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          api.deleteCollection(c.id).then(refreshData);
                        }}
                        className="text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="text-xs text-zinc-400 mt-1">
                      {c.document_count ?? 0} document(s)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'search' && (
            <div className="space-y-4">
              <h1 className="text-lg font-semibold">Search Knowledge Base</h1>
              <form onSubmit={runSearch} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search exact keywords or ask in natural language..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#12161f] px-3.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    {searching ? 'Searching...' : 'Search'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
                    {(['hybrid', 'keyword', 'semantic'] as SearchMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSearchMode(m)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize ${
                          searchMode === m
                            ? 'bg-indigo-500 text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#12161f] px-2.5 py-1 text-xs text-zinc-300"
                  >
                    <option value="">All file types</option>
                    <option value="pdf">PDF</option>
                    <option value="png">PNG</option>
                    <option value="jpg">JPG</option>
                  </select>

                  <select
                    value={filterCollection}
                    onChange={(e) => setFilterCollection(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#12161f] px-2.5 py-1 text-xs text-zinc-300"
                  >
                    <option value="">All collections</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </form>

              <div className="space-y-2">
                {searchResults.map((res, idx) => (
                  <div
                    key={res.chunk_id}
                    onClick={() => openSearchResult(res, searchResults, idx)}
                    className="rounded-xl border border-white/10 bg-[#12161f] p-3.5 hover:border-indigo-500/50 cursor-pointer transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">{res.filename}</span>
                      <span className="text-[11px] text-indigo-300">
                        Page {res.page_number} · Score {res.score.toFixed(3)}
                        {res.ocr_confidence != null &&
                          ` · OCR ${Math.round(res.ocr_confidence * 100)}%`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{res.snippet}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'assistant' && (
            <div className="flex flex-col h-[calc(100vh-3rem)] max-w-4xl">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div>
                  <h1 className="text-lg font-semibold">AI Knowledge Assistant</h1>
                  <p className="text-[11px] text-zinc-400">
                    Grounded answers with clickable citations to your exact document pages.
                  </p>
                </div>
                {assistantStatus && (
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      assistantStatus.available
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {assistantStatus.provider}: {assistantStatus.model}
                    {!assistantStatus.available && ' (Setup needed)'}
                  </span>
                )}
              </div>

              {assistantStatus && !assistantStatus.available && (
                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  {assistantStatus.message}
                </div>
              )}

              <div className="flex-1 overflow-y-auto py-4 space-y-4">
                {chatMessages.length === 0 && (
                  <div className="text-center text-xs text-zinc-500 py-12">
                    Ask a question about your uploaded notes, PDFs, or handwritten pages.
                  </div>
                )}

                {chatMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-4 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-indigo-500/15 border border-indigo-500/25 ml-12'
                        : 'bg-[#12161f] border border-white/10 mr-6'
                    }`}
                  >
                    <div className="font-semibold text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                      {m.role === 'user' ? 'You' : 'Recall Assistant'}
                    </div>
                    <div className="whitespace-pre-wrap text-zinc-100">{m.content}</div>

                    {m.rag && m.rag.citations.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
                        <div className="text-[11px] font-medium text-zinc-400">Citations</div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.rag.citations.map((c) => (
                            <button
                              key={`${c.index}-${c.document_id}-${c.page_number}`}
                              onClick={() =>
                                setViewer({ documentId: c.document_id, pageNumber: c.page_number })
                              }
                              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] text-indigo-200 hover:bg-indigo-500/20 transition"
                            >
                              <span>[{c.index}]</span>
                              <span className="truncate max-w-44">{c.filename}</span>
                              <span className="text-indigo-400">p.{c.page_number}</span>
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={() =>
                            setChatMessages((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, showPassages: !item.showPassages } : item
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 pt-1"
                        >
                          {m.showPassages ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                          Inspect retrieved passages ({m.rag.retrieved_passages.length})
                        </button>

                        {m.showPassages && (
                          <div className="space-y-1.5 pt-1">
                            {m.rag.retrieved_passages.map((p) => (
                              <div
                                key={p.chunk_id}
                                onClick={() =>
                                  setViewer({
                                    documentId: p.document_id,
                                    pageNumber: p.page_number,
                                  })
                                }
                                className="rounded border border-white/10 bg-black/30 p-2 text-[11px] text-zinc-400 hover:border-indigo-500/40 cursor-pointer"
                              >
                                <div className="text-zinc-300 font-medium">
                                  {p.filename} — Page {p.page_number}
                                </div>
                                <div className="mt-0.5 line-clamp-3">{p.chunk_text}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={sendChat} className="pt-3 border-t border-white/10 flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask a question grounded in your documents..."
                  className="flex-1 rounded-lg border border-white/10 bg-[#12161f] px-3.5 py-2.5 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={chatLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> {chatLoading ? 'Thinking...' : 'Ask'}
                </button>
              </form>
            </div>
          )}

          {tab === 'settings' && settings && (
            <div className="space-y-5 max-w-2xl">
              <h1 className="text-lg font-semibold">Settings</h1>

              <div className="rounded-xl border border-white/10 bg-[#12161f] p-4 space-y-4 text-xs">
                <div>
                  <label className="block text-zinc-400 mb-1">LLM Provider</label>
                  <select
                    value={settings.llm_provider}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        llm_provider: e.target.value as 'gemini' | 'ollama',
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#0b0d11] px-3 py-2 text-zinc-100"
                  >
                    <option value="gemini">Gemini API (Cloud)</option>
                    <option value="ollama">Ollama (Local)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">
                    Gemini API Key {settings.has_gemini_key ? '(Configured)' : '(Not set)'}
                  </label>
                  <input
                    type="password"
                    value={geminiKeyInput}
                    onChange={(e) => setGeminiKeyInput(e.target.value)}
                    placeholder="Enter Gemini API key to update..."
                    className="w-full rounded-lg border border-white/10 bg-[#0b0d11] px-3 py-2 text-zinc-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-400 mb-1">Chunk Size</label>
                    <input
                      type="number"
                      value={settings.chunk_size}
                      onChange={(e) =>
                        setSettings({ ...settings, chunk_size: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#0b0d11] px-3 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1">Chunk Overlap</label>
                    <input
                      type="number"
                      value={settings.chunk_overlap}
                      onChange={(e) =>
                        setSettings({ ...settings, chunk_overlap: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#0b0d11] px-3 py-2 text-zinc-100"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={async () => {
                      const patch: Partial<AppSettings> = {
                        llm_provider: settings.llm_provider,
                        chunk_size: settings.chunk_size,
                        chunk_overlap: settings.chunk_overlap,
                      };
                      if (geminiKeyInput.trim()) {
                        patch.gemini_api_key = geminiKeyInput.trim();
                      }
                      const updated = await api.updateSettings(patch);
                      setSettings(updated);
                      setGeminiKeyInput('');
                      showToast('Settings saved.');
                    }}
                    className="rounded-lg bg-indigo-500 px-4 py-2 font-medium text-white hover:bg-indigo-400"
                  >
                    Save Settings
                  </button>

                  <button
                    onClick={async () => {
                      const res = await api.reindexAll();
                      showToast(`Queued ${res.queued} document(s) for re-indexing.`);
                    }}
                    className="rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-zinc-200 hover:bg-white/10"
                  >
                    Re-index All Documents
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Split-View Document / PDF Viewer */}
        {viewer && (
          <div className="w-[52%] h-full shrink-0">
            <PDFViewer
              documentId={viewer.documentId}
              initialPage={viewer.pageNumber}
              highlightBoxes={activeSearchResult?.bounding_boxes ?? []}
              highlightSnippet={activeSearchResult?.snippet}
              onClose={() => setViewer(null)}
              hasPrevResult={
                viewer.resultList !== undefined &&
                viewer.resultIndex !== undefined &&
                viewer.resultIndex > 0
              }
              hasNextResult={
                viewer.resultList !== undefined &&
                viewer.resultIndex !== undefined &&
                viewer.resultIndex < viewer.resultList.length - 1
              }
              onPrevResult={() => {
                if (!viewer.resultList || viewer.resultIndex === undefined) return;
                const nextIdx = viewer.resultIndex - 1;
                if (nextIdx >= 0) {
                  openSearchResult(viewer.resultList[nextIdx], viewer.resultList, nextIdx);
                }
              }}
              onNextResult={() => {
                if (!viewer.resultList || viewer.resultIndex === undefined) return;
                const nextIdx = viewer.resultIndex + 1;
                if (nextIdx < viewer.resultList.length) {
                  openSearchResult(viewer.resultList[nextIdx], viewer.resultList, nextIdx);
                }
              }}
            />
          </div>
        )}
      </main>

      <CommandSearchModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onSelectResult={openSearchResult}
      />

      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/70 backdrop-blur-xs border-2 border-dashed border-indigo-400 pointer-events-none">
          <div className="text-center">
            <Upload className="h-10 w-10 text-indigo-300 mx-auto mb-2" />
            <div className="text-sm font-semibold text-white">
              Drop PDFs or handwritten note images to import
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-white/15 bg-[#181c26] px-4 py-2.5 text-xs text-zinc-100 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
