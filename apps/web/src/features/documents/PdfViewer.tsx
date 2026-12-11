'use client';

import { ChevronLeft, ChevronRight, Layers, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface PdfPageHandle {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
    cancel: () => void;
    promise: Promise<void>;
  };
  cleanup?: () => void;
}

interface PdfDocHandle {
  numPages: number;
  getPage: (p: number) => Promise<PdfPageHandle>;
  destroy: () => Promise<void>;
}

export function PdfViewer({
  signedUrl,
  previewUrl,
  pageNumber,
  totalPages,
  onPageChange,
}: {
  signedUrl: string | null;
  previewUrl?: string | null;
  pageNumber: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const singleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const allCanvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});
  const allPageContainerRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const suppressObserverUntilRef = useRef<number>(0);

  const [pdfDoc, setPdfDoc] = useState<PdfDocHandle | null>(null);
  const [numPages, setNumPages] = useState(totalPages || 1);
  const [scale, setScale] = useState(1.25);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [jumpInput, setJumpInput] = useState('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const effectiveTotal = Math.max(numPages, totalPages, 1);

  // Load PDF document once per signedUrl
  useEffect(() => {
    if (!signedUrl) {
      setPdfDoc(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let loadedDoc: PdfDocHandle | null = null;

    async function load() {
      try {
        setLoading(true);
        setRenderError(null);
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();

        const loadingTask = pdfjs.getDocument({ url: signedUrl! });
        const doc = (await loadingTask.promise) as unknown as PdfDocHandle;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        loadedDoc = doc;
        setNumPages(doc.numPages);
        setPdfDoc(doc);
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Unable to load PDF');
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
      setPdfDoc(null);
      void loadedDoc?.destroy();
    };
  }, [signedUrl]);

  // Render single page or all pages
  useEffect(() => {
    if (!pdfDoc) return;

    let cancelled = false;
    let activeTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function renderPageToCanvas(pageNum: number, canvas: HTMLCanvasElement) {
      const page = await pdfDoc!.getPage(pageNum);
      if (cancelled) return;

      const viewport = page.getViewport({ scale });
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      activeTask = page.render({ canvasContext: ctx, viewport });
      await activeTask.promise;
      page.cleanup?.();
    }

    async function renderPages() {
      try {
        setLoading(true);
        setRenderError(null);

        if (viewMode === 'single') {
          const safePage = Math.max(1, Math.min(pageNumber, pdfDoc!.numPages));
          const canvas = singleCanvasRef.current;
          if (canvas) {
            await renderPageToCanvas(safePage, canvas);
          }
        } else {
          for (let p = 1; p <= pdfDoc!.numPages; p += 1) {
            if (cancelled) break;
            const canvas = allCanvasRefs.current[p];
            if (canvas) {
              await renderPageToCanvas(p, canvas);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unable to render PDF';
          if (!msg.toLowerCase().includes('cancel')) {
            setRenderError(msg);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void renderPages();

    return () => {
      cancelled = true;
      activeTask?.cancel();
    };
  }, [pdfDoc, viewMode, pageNumber, scale]);

  // Sync active pageNumber while scrolling in All Pages mode
  useEffect(() => {
    if (viewMode !== 'all' || !scrollRef.current) return;
    const root = scrollRef.current;

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < suppressObserverUntilRef.current) return;
        let bestPage: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const p = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (Number.isFinite(p) && p >= 1) {
              bestRatio = entry.intersectionRatio;
              bestPage = p;
            }
          }
        }
        if (bestPage !== null && bestPage !== pageNumber) {
          onPageChange(bestPage);
        }
      },
      { root, threshold: [0.25, 0.5, 0.75] },
    );

    for (let p = 1; p <= effectiveTotal; p += 1) {
      const el = allPageContainerRefs.current[p];
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [viewMode, effectiveTotal, pageNumber, onPageChange]);

  const goToPage = (target: number) => {
    const clamped = Math.max(1, Math.min(target, effectiveTotal));
    onPageChange(clamped);
    if (viewMode === 'all') {
      suppressObserverUntilRef.current = Date.now() + 600;
      const el = allPageContainerRefs.current[clamped];
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    goToPage(parsed);
    setJumpInput('');
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous page"
            disabled={pageNumber <= 1}
            onClick={() => goToPage(pageNumber - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="px-2 text-xs font-medium text-ink">
            Page {pageNumber} of {effectiveTotal}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next page"
            disabled={pageNumber >= effectiveTotal}
            onClick={() => goToPage(pageNumber + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>

          <form onSubmit={handleJumpSubmit} className="ml-1 flex items-center gap-1">
            <Input
              type="number"
              min={1}
              max={effectiveTotal}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="Jump to"
              aria-label="Jump to page"
              className="h-8 w-20 px-2 text-xs"
            />
            <Button type="submit" variant="outline" size="sm" className="h-8 px-2.5 text-xs">
              Go
            </Button>
          </form>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant={viewMode === 'all' ? 'default' : 'outline'}
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs"
            onClick={() => setViewMode((m) => (m === 'single' ? 'all' : 'single'))}
            aria-pressed={viewMode === 'all'}
          >
            <Layers className="h-3.5 w-3.5" />
            All pages
          </Button>

          <Button
            variant="outline"
            size="icon"
            aria-label="Zoom out"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.25).toFixed(2))))}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="w-12 text-center text-xs text-muted">{Math.round(scale * 100)}%</span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Zoom in"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-auto bg-subtle p-4">
        <div className="flex min-h-full w-max min-w-full items-start justify-center">
          {renderError && previewUrl ? (
            <img
              src={previewUrl}
              alt={`Document page ${pageNumber}`}
              className="max-w-full rounded border border-border bg-white shadow-sm"
            />
          ) : renderError ? (
            <p className="text-sm text-danger">{renderError}</p>
          ) : viewMode === 'single' ? (
            <div className="relative">
              {loading && (
                <div className="mb-2 text-center text-xs text-muted" role="status">
                  Rendering page {pageNumber}...
                </div>
              )}
              <canvas ref={singleCanvasRef} className="rounded border border-border bg-white shadow-sm" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              {loading && (
                <div className="text-center text-xs text-muted" role="status">
                  Rendering all {effectiveTotal} pages...
                </div>
              )}
              {Array.from({ length: effectiveTotal }, (_, idx) => idx + 1).map((p) => (
                <div
                  key={p}
                  data-page-number={p}
                  ref={(el) => {
                    allPageContainerRefs.current[p] = el;
                  }}
                  className="flex flex-col items-center gap-1.5"
                >
                  <span className="text-[11px] font-medium text-muted">Page {p}</span>
                  <canvas
                    ref={(el) => {
                      allCanvasRefs.current[p] = el;
                    }}
                    className="rounded border border-border bg-white shadow-sm"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
