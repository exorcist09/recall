'use client';

import { FileUp } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { MAX_PDF_SIZE_BYTES, formatBytes } from '@recall/shared';
import type { FolderDto } from '@recall/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useUploadDocument } from '@/hooks/useDocuments';
import { ApiClientError } from '@/lib/api';

export function UploadDialog({
  open,
  onOpenChange,
  folders,
  defaultFolderId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderDto[];
  defaultFolderId: string | null;
}) {
  const upload = useUploadDocument();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState<string>(defaultFolderId ?? '');
  const [localError, setLocalError] = useState<string | null>(null);
  const [uploadingMode, setUploadingMode] = useState<'only' | 'process' | null>(null);

  const handleFilePick = (picked: File | null) => {
    setLocalError(null);
    if (!picked) {
      setFile(null);
      return;
    }
    if (picked.type !== 'application/pdf' && !picked.name.toLowerCase().endsWith('.pdf')) {
      setLocalError('Only PDF files are supported.');
      return;
    }
    if (picked.size > MAX_PDF_SIZE_BYTES) {
      setLocalError(`File exceeds ${formatBytes(MAX_PDF_SIZE_BYTES)} limit.`);
      return;
    }
    setFile(picked);
    if (!title) {
      setTitle(picked.name.replace(/\.pdf$/i, ''));
    }
  };

  const runUpload = async (shouldProcess: boolean) => {
    if (!file) {
      setLocalError('Select a PDF file first.');
      return;
    }

    setUploadingMode(shouldProcess ? 'process' : 'only');
    try {
      await upload.mutateAsync({
        file,
        title: title.trim() || undefined,
        folderId: folderId || null,
        process: shouldProcess,
      });
      setFile(null);
      setTitle('');
      setLocalError(null);
      onOpenChange(false);
    } catch {
      // Handled via upload.error
    } finally {
      setUploadingMode(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runUpload(true);
  };

  const errorMessage =
    localError ??
    (upload.error instanceof ApiClientError
      ? upload.error.message
      : upload.error
        ? 'Upload failed.'
        : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Upload scanned PDF</DialogTitle>
        <DialogDescription>
          Stored privately in Supabase Storage. Upload only, or queue immediately for OCR and vector indexing.
        </DialogDescription>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="pdf-file" className="block text-sm font-medium text-ink">
              PDF file (max {formatBytes(MAX_PDF_SIZE_BYTES)})
            </label>
            <label
              htmlFor="pdf-file"
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-canvas px-4 py-6 text-center hover:border-accent"
            >
              <FileUp className="mb-2 h-6 w-6 text-muted" />
              <span className="text-sm font-medium text-ink">
                {file ? `${file.name} (${formatBytes(file.size)})` : 'Choose a PDF file'}
              </span>
              <span className="mt-1 text-xs text-muted">application/pdf</span>
              <input
                id="pdf-file"
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="doc-title" className="block text-sm font-medium text-ink">
              Title
            </label>
            <Input
              id="doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Optional display title"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="doc-folder" className="block text-sm font-medium text-ink">
              Folder
            </label>
            <select
              id="doc-folder"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
            >
              <option value="">Unfiled</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs text-danger">
              {errorMessage}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={upload.isPending || !file}
              onClick={() => void runUpload(false)}
            >
              {upload.isPending && uploadingMode === 'only' ? 'Uploading...' : 'Upload only'}
            </Button>
            <Button type="submit" disabled={upload.isPending || !file}>
              {upload.isPending && uploadingMode === 'process' ? 'Uploading...' : 'Upload & process'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
