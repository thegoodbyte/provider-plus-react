import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, FileText, X } from 'lucide-react';
import { MedicalArtifact } from '../types';
import AppleButton from './AppleButton';

interface FlatFile {
  key: string;
  artifactTitle: string;
  file: any;
  fileName: string;
  isImage: boolean;
  isPdf: boolean;
}

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif', '.bmp'];

const isImageFile = (file: any): boolean => {
  if (typeof file?.mimeType === 'string') return file.mimeType.startsWith('image/');
  const name = String(file?.fileName || file?.url || file?.filePath || '').toLowerCase();
  return IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext));
};

const fileSrc = (file: any): string => file?.url || file?.filePath || file?.s3Key || '';
const thumbSrc = (file: any): string => file?.thumbnailUrl || file?.thumbnailPath || fileSrc(file);
const PdfPreview = lazy(() => import('./MedicalReviewPdfPreview'));

/**
 * PPVC-1088: inline document viewer for the unauthenticated MRR quick-access
 * page. Artifacts commonly carry several files under one logical document
 * (e.g. one "Entry EKG" artifact with 5 photographed strips) - the mockups'
 * "1 of 5 images" counter flattens every artifact's files into a single
 * navigable sequence rather than nesting a carousel per artifact, which
 * keeps prev/next and the thumbnail filmstrip meaningful across the whole
 * request regardless of how the files are grouped into artifacts upstream.
 *
 * Files already arrive with presigned URLs (PPVC-1069) - images render via
 * a plain <img>. PDFs can be read in the full-screen preview.
 */
const MedicalReviewQuickAccessViewer: React.FC<{ artifacts: MedicalArtifact[] }> = ({ artifacts }) => {
  const files = useMemo<FlatFile[]>(() => {
    const flat: FlatFile[] = [];
    (artifacts || []).forEach((artifact) => {
      (artifact.files || []).forEach((file: any, index: number) => {
        flat.push({
          key: `${artifact._id || artifact.title}-${file.fileName || index}`,
          artifactTitle: artifact.title || 'Document',
          file,
          fileName: file.fileName || `File ${index + 1}`,
          isImage: isImageFile(file),
          isPdf: file.mimeType === 'application/pdf' || /\.pdf$/i.test(file.fileName || ''),
        });
      });
    });
    return flat;
  }, [artifacts]);

  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  // PPVC-1091: the lightbox previously had no Escape-key handler, and the
  // enlarged <img> stopped click propagation so it could be closed only by
  // precisely tapping the small X button -- on a real phone, a tap anywhere
  // near (but still technically inside) the image's bounding box silently
  // did nothing. Closing now works via the X button, tapping anywhere in the
  // lightbox (including the image itself, since there's no pan/zoom to
  // protect here), and Escape.
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  if (files.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">Documents</h2>
        <p className="mt-3 text-base text-gray-500">No documents are attached to this request.</p>
      </div>
    );
  }

  const safeIndex = Math.min(index, files.length - 1);
  const current = files[safeIndex];
  const goTo = (next: number) => setIndex((next + files.length) % files.length);

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">{current.artifactTitle}</h2>
        {files.length > 1 && (
          <span className="shrink-0 text-sm text-gray-500">
            {safeIndex + 1} of {files.length} {files.every((file) => file.isImage) ? 'images' : 'files'}
          </span>
        )}
      </div>

      <div className="relative mt-4 overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
        {current.isImage ? (
          <AppleButton variant="ghost"
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="!block w-full !p-0"
            aria-label={`Enlarge ${current.fileName}`}
          >
            <img src={fileSrc(current.file)} alt={current.fileName} className="max-h-[60vh] w-full object-contain" />
          </AppleButton>
        ) : (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 p-8 text-center">
            <FileText className="h-12 w-12 text-gray-400" aria-hidden="true" />
            <p className="text-base font-medium text-gray-700">{current.fileName}</p>
            {current.isPdf && fileSrc(current.file) && (
              <AppleButton type="button" onClick={() => setPdfOpen(true)}
                className="min-h-11 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white">
                Preview PDF full screen
              </AppleButton>
            )}
            <a
              href={fileSrc(current.file)}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800"
            >
              Open file
            </a>
          </div>
        )}

        {current.isImage && (
          <AppleButton variant="ghost"
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-gray-900/80 px-3 py-2 text-sm font-semibold text-white"
          >
            <Expand className="h-4 w-4" aria-hidden="true" /> Tap to enlarge
          </AppleButton>
        )}
      </div>

      {files.length > 1 && (
        <div className="mt-3 flex items-center gap-2">
          <AppleButton variant="ghost"
            type="button"
            onClick={() => goTo(safeIndex - 1)}
            aria-label="Previous file"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-600 active:bg-gray-100"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </AppleButton>
          <div className="flex flex-1 gap-2 overflow-x-auto">
            {files.map((flatFile, fileIndex) => (
              <AppleButton variant="ghost"
                key={flatFile.key}
                type="button"
                onClick={() => setIndex(fileIndex)}
                aria-label={`Show ${flatFile.fileName}`}
                aria-current={fileIndex === safeIndex}
                className={`!p-0 h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-gray-50 ${fileIndex === safeIndex ? 'border-green-600' : 'border-gray-200'}`}
              >
                {flatFile.isImage ? (
                  <img src={thumbSrc(flatFile.file)} alt="" className="h-full w-full object-cover" />
                ) : (
                  <FileText className="h-full w-full p-3 text-gray-400" aria-hidden="true" />
                )}
              </AppleButton>
            ))}
          </div>
          <AppleButton variant="ghost"
            type="button"
            onClick={() => goTo(safeIndex + 1)}
            aria-label="Next file"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-600 active:bg-gray-100"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </AppleButton>
        </div>
      )}

      <p className="mt-2 truncate text-sm text-gray-500">{current.fileName}</p>

      {pdfOpen && current.isPdf && (
        <Suspense fallback={<p role="status">Opening PDF preview…</p>}>
          <PdfPreview name={current.fileName} url={fileSrc(current.file)} onClose={() => setPdfOpen(false)} />
        </Suspense>
      )}

      {lightboxOpen && current.isImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${current.fileName} enlarged`}
        >
          <AppleButton variant="ghost"
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close enlarged image"
            style={{ top: 'max(1rem, env(safe-area-inset-top))', right: 'max(1rem, env(safe-area-inset-right))' }}
            className="absolute flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white"
          >
            <X className="h-7 w-7" aria-hidden="true" />
          </AppleButton>
          <img
            src={fileSrc(current.file)}
            alt={current.fileName}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      )}
    </div>
  );
};

export default MedicalReviewQuickAccessViewer;
