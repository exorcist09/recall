import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FileText,
  X,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { api, getBaseUrl } from '../api';
import type { BoundingBox, DocumentItem, PageDetail } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PDFViewerProps {
  documentId: number;
  initialPage?: number;
  highlightBoxes?: BoundingBox[];
  highlightSnippet?: string;
  onClose?: () => void;
  onPrevResult?: () => void;
  onNextResult?: () => void;
  hasPrevResult?: boolean;
  hasNextResult?: boolean;
}

export const PDFViewer: React.FC<PDFViewerProps> = ({
  documentId,
  initialPage = 1,
  highlightBoxes = [],
  highlightSnippet,
  onClose,
  onPrevResult,
  onNextResult,
  hasPrevResult,
  hasNextResult,
}) => {
  const [doc, setDoc] = useState<(DocumentItem & { pages: PageDetail[] }) | null>(null);
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [zoom, setZoom] = useState(1.2);
  const [pageDetail, setPageDetail] = useState<PageDetail | null>(null);
  const [baseUrl, setBaseUrl] = useState('http://127.0.0.1:47821/api/v1');
  const [showTextPanel, setShowTextPanel] = useState(true);
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [renderDims, setRenderDims] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPageNumber(initialPage);
  }, [initialPage, documentId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const url = await getBaseUrl();
      if (cancelled) return;
      setBaseUrl(url);
      const d = await api.getDocument(documentId, true);
      if (cancelled) return;
      setDoc(d);

      if (d.fileType === 'pdf') {
        const loadingTask = pdfjsLib.getDocument(`${url}/documents/${documentId}/file`);
        const pdf = await loadingTask.promise;
        if (!cancelled) setPdfProxy(pdf);
      } else {
        setPdfProxy(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  useEffect(() => {
    let cancelled = false;
    api
      .getPage(documentId, pageNumber)
      .then((p) => {
        if (!cancelled) setPageDetail(p);
      })
      .catch(() => {
        if (!cancelled) setPageDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, pageNumber]);

  useEffect(() => {
    if (!pdfProxy || !canvasRef.current) return;
    let cancelled = false;

    (async () => {
      const safePage = Math.max(1, Math.min(pageNumber, pdfProxy.numPages));
      const page = await pdfProxy.getPage(safePage);
      if (cancelled) return;

      const viewport = page.getViewport({ scale: zoom });
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      setRenderDims({ width: viewport.width, height: viewport.height });

      await page.render({ canvasContext: ctx, viewport }).promise;
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfProxy, pageNumber, zoom]);

  const totalPages = doc?.pageCount || pdfProxy?.numPages || 1;
  const isPdf = doc?.fileType === 'pdf';

  return (
    <div className="flex h-full flex-col bg-[#0e1117] border-l border-white/10">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 bg-[#12161f]">
        <div className="flex items-center gap-3 min-w-0">
          <FileText className="h-4 w-4 text-indigo-400 shrink-0" />
          <span className="truncate text-sm font-medium text-zinc-100">
            {doc?.filename ?? 'Loading...'}
          </span>
          {doc?.processingStatus && (
            <span className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400">
              {doc.processingStatus}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {(onPrevResult || onNextResult) && (
            <div className="flex items-center gap-1 mr-2 border-r border-white/10 pr-2">
              <button
                onClick={onPrevResult}
                disabled={!hasPrevResult}
                title="Previous search result"
                className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                onClick={onNextResult}
                disabled={!hasNextResult}
                title="Next search result"
                className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 disabled:opacity-30"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5">
            <button
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              disabled={pageNumber <= 1}
              className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs text-zinc-300 px-1.5 tabular-nums">
              {pageNumber} / {totalPages}
            </span>
            <button
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              disabled={pageNumber >= totalPages}
              className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="p-1 text-zinc-400 hover:text-white"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="text-xs text-zinc-300 w-10 text-center tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
              className="p-1 text-zinc-400 hover:text-white"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={() => setShowTextPanel((v) => !v)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              showTextPanel
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Extracted Text
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Viewer + Extracted Text Split */}
      <div className="flex flex-1 min-h-0">
        {/* Page Thumbnails Strip for multi-page PDFs */}
        {isPdf && totalPages > 1 && (
          <div className="w-24 overflow-y-auto border-r border-white/10 bg-[#0b0d11] p-2 space-y-2 shrink-0">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
              <button
                key={num}
                onClick={() => setPageNumber(num)}
                className={`w-full rounded border p-1.5 text-center transition ${
                  num === pageNumber
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                    : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/25'
                }`}
              >
                <div className="text-[11px] font-medium">Page {num}</div>
              </button>
            ))}
          </div>
        )}

        {/* Document Canvas / Image */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto bg-[#080a0e] p-6 flex justify-center items-start"
        >
          {isPdf ? (
            <div className="relative inline-block shadow-2xl border border-white/10 bg-white">
              <canvas ref={canvasRef} />
              {/* Render authentic OCR/PyMuPDF bounding box overlays when available */}
              {highlightBoxes.length > 0 &&
                pageDetail &&
                pageDetail.pageWidth > 0 &&
                renderDims.width > 0 &&
                highlightBoxes.slice(0, 25).map((box, idx) => {
                  const scaleX = renderDims.width / pageDetail.pageWidth;
                  const scaleY = renderDims.height / pageDetail.pageHeight;
                  return (
                    <div
                      key={idx}
                      title={box.text}
                      style={{
                        left: box.x1 * scaleX,
                        top: box.y1 * scaleY,
                        width: Math.max(4, (box.x2 - box.x1) * scaleX),
                        height: Math.max(4, (box.y2 - box.y1) * scaleY),
                      }}
                      className="absolute pointer-events-none bg-amber-400/30 border border-amber-400/80 rounded-xs"
                    />
                  );
                })}
            </div>
          ) : (
            <div className="relative inline-block shadow-2xl border border-white/10">
              <img
                src={`${baseUrl}/documents/${documentId}/file`}
                alt={doc?.filename ?? 'Document'}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                className="max-w-full rounded"
              />
            </div>
          )}
        </div>

        {/* Extracted Text / OCR Verification Panel */}
        {showTextPanel && (
          <div className="w-80 border-l border-white/10 bg-[#10131a] flex flex-col shrink-0">
            <div className="border-b border-white/10 px-4 py-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Page {pageNumber} Content
              </span>
              {pageDetail?.ocrConfidence != null && (
                <span className="text-[11px] text-zinc-400">
                  {pageDetail.ocrEngine} · {Math.round(pageDetail.ocrConfidence * 100)}% conf
                </span>
              )}
            </div>
            {highlightSnippet && (
              <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                <div className="font-semibold mb-1 text-amber-300">Matched Passage</div>
                <p className="leading-relaxed">{highlightSnippet}</p>
              </div>
            )}
            <div className="flex-1 overflow-y-auto p-4 text-xs leading-relaxed text-zinc-300 whitespace-pre-wrap font-mono">
              {pageDetail?.extractedText || 'No extracted text available for this page yet.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
