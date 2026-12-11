'use client';

import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [numPages, setNumPages] = useState(totalPages || 1);
  const [scale, setScale] = useState(1.25);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!signedUrl) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let pdfDoc: { numPages: number; getPage: (p: number) => Promise<unknown>; destroy: () => Promise<void> } | null = null;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function render() {
      try {
        setLoading(true);
        setRenderError(null);
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();

        const loadingTask = pdfjs.getDocument({ url: signedUrl! });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        pdfDoc = doc;
        setNumPages(doc.numPages);

        const safePage = Math.max(1, Math.min(pageNumber, doc.numPages));
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Unable to render PDF');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void render();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      void pdfDoc?.destroy();
    };
  }, [signedUrl, pageNumber, scale]);

  const effectiveTotal = Math.max(numPages, totalPages, 1);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous page"
            disabled={pageNumber <= 1}
            onClick={() => onPageChange(Math.max(1, pageNumber - 1))}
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
            onClick={() => onPageChange(Math.min(effectiveTotal, pageNumber + 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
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

      <div className="min-h-0 min-w-0 flex-1 overflow-auto bg-subtle p-4">
        <div className="flex min-h-full w-max min-w-full items-start justify-center">
          {renderError && previewUrl ? (
            <img
              src={previewUrl}
              alt={`Document page ${pageNumber}`}
              className="max-w-full rounded border border-border bg-white shadow-sm"
            />
          ) : renderError ? (
            <p className="text-sm text-danger">{renderError}</p>
          ) : (
            <div className="relative">
              {loading && (
                <div className="mb-2 text-center text-xs text-muted" role="status">
                  Rendering page {pageNumber}...
                </div>
              )}
              <canvas ref={canvasRef} className="rounded border border-border bg-white shadow-sm" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
