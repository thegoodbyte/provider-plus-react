import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import AppleButton from './AppleButton';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export default function MedicalReviewPdfPreview({ name, url, onClose }: {
  name: string;
  url: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let task: ReturnType<typeof getDocument> | undefined;
    setPdf(null);
    setReady(false);
    setError(false);
    setPage(1);
    void (async () => {
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('PDF unavailable');
        const data = await response.arrayBuffer();
        if (!active) return;
        task = getDocument({ data, useWasm: false });
        const document = await task.promise;
        if (active) setPdf(document);
      } catch {
        if (active) setError(true);
      }
    })();
    return () => {
      active = false;
      controller.abort();
      void task?.destroy().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (!pdf) return;
    let active = true;
    let render: RenderTask | undefined;
    setReady(false);
    setError(false);
    void (async () => {
      try {
        const pdfPage = await pdf.getPage(page);
        const canvas = canvasRef.current;
        if (!active || !canvas) return;
        const original = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(2.5, 2200 / Math.max(original.width, original.height));
        const viewport = pdfPage.getViewport({ scale });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        render = pdfPage.render({ canvas, viewport });
        await render.promise;
        if (active) setReady(true);
      } catch {
        if (active) setError(true);
      }
    })();
    return () => {
      active = false;
      render?.cancel();
    };
  }, [pdf, page]);

  const closePreview = () => {
    dialogRef.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={`PDF preview: ${name}`}
      onCancel={(event) => { event.preventDefault(); closePreview(); }}
      className="fixed inset-0 m-0 h-screen max-h-none w-screen max-w-none overflow-hidden bg-gray-50 text-gray-900"
      style={{ height: '100dvh' }}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b bg-white px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <h2 className="min-w-0 truncate text-base font-semibold" title={name}>{name}</h2>
          <AppleButton variant="ghost" size="sm" type="button" onClick={closePreview} aria-label="Close PDF preview" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border">
            <X className="h-5 w-5" aria-hidden="true" />
          </AppleButton>
        </header>
        <div key={page} className="min-h-0 flex-1 overflow-auto overscroll-contain px-3 py-4">
          {error ? (
            <p role="alert" className="text-center">This PDF could not be previewed. Use Open file to read it.</p>
          ) : !ready && <p role="status" className="text-center">Loading PDF…</p>}
          <canvas ref={canvasRef} aria-label={`PDF page ${page}`} role="img"
            className={`mx-auto h-auto w-full max-w-4xl bg-white shadow ${ready && !error ? '' : 'hidden'}`} />
        </div>
        <footer className="flex flex-wrap items-center justify-center gap-3 border-t bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {pdf && (
            <>
              <AppleButton variant="ghost" size="sm" type="button" disabled={page === 1} aria-label="Previous PDF page"
                onClick={() => setPage(page - 1)} className="grid h-11 w-11 place-items-center rounded-lg border disabled:opacity-40">
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </AppleButton>
              <span aria-live="polite" className="text-sm">Page {page} of {pdf.numPages}</span>
              <AppleButton variant="ghost" size="sm" type="button" disabled={page === pdf.numPages} aria-label="Next PDF page"
                onClick={() => setPage(page + 1)} className="grid h-11 w-11 place-items-center rounded-lg border disabled:opacity-40">
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </AppleButton>
            </>
          )}
          <a href={url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center px-2 text-sm font-semibold text-blue-800 underline">Open file</a>
        </footer>
      </div>
    </dialog>
  );
}
