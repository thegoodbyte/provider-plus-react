import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
  lazy,
  Suspense,
} from "react";
import { MedicalReviewRequest } from "../types";
import { medicalArtifactsApi } from "../services/api";
import AppleButton from "./AppleButton";
import ResponsiveModal from "./ResponsiveModal";
import { findReviewerTranslation } from "./MedicalReviewRequestsPage.helpers";
import { apiErrorMessage } from "../utils/apiErrorMessage";
const PdfPreview = lazy(() => import("./MedicalReviewPdfPreview"));
const readable = (v: any): string =>
  v == null
    ? "Not provided"
    : Array.isArray(v)
      ? v.map(readable).join("; ")
      : typeof v === "object"
        ? Object.entries(v)
            .map(([k, val]) => k.replace(/_/g, " ") + ": " + readable(val))
            .join("; ")
        : String(v);
export default function MedicalReviewDocumentViewer({
  request,
  onRefresh,
}: {
  request: MedicalReviewRequest;
  onRefresh: () => void;
}) {
  const rootRef = useRef<HTMLElement>(null);

  const files = useMemo(
    () =>
      (request.artifactIds || []).flatMap((a) =>
        typeof a === "object"
          ? [
              ...((a.files?.length
                ? a.files
                : [
                    {
                      fileName: a.title || "Submitted record",
                      structured: true,
                    },
                  ]) as any[]),
              ...(findReviewerTranslation(a as any, "en")?.status === "ready"
                ? [
                    {
                      fileName: "English · AI",
                      structured: true,
                      variant: "english_translation",
                    },
                  ]
                : []),
            ].map((file: any) => ({ artifact: a, file }))
          : [],
      ),
    [request.artifactIds],
  );
  const [variant, setVariant] = useState("original"),
    [index, setIndex] = useState(0),
    [url, setUrl] = useState(""),
    [mime, setMime] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [full, setFull] = useState(false),
    [zoom, setZoom] = useState(100),
    [generating, setGenerating] = useState(false);
  useEffect(() => {
    if (!full) return;
    const opener = document.activeElement as HTMLElement | null;
    const dialog = rootRef.current?.querySelector<HTMLElement>("[role=dialog]");
    const fields = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
        ) || [],
      );
    fields()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const f = fields(),
        first = f[0],
        last = f[f.length - 1];
      if (!first) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if (opener?.isConnected) opener.focus();
    };
  }, [full]);
  const selectedFiles = files.filter(({ file }) =>
    variant === "english"
      ? file.variant === "english_translation"
      : file.variant !== "english_translation",
  );
  const item =
    selectedFiles[Math.min(index, Math.max(0, selectedFiles.length - 1))];
  useEffect(() => {
    let active = true,
      objectUrl = "";
    setUrl("");
    setError("");
    setLoading(Boolean(item));
    if (item?.file.structured) setLoading(false);
    if (item && !item.file.structured) {
      const key = item.file.s3Key || item.file.filePath;
      if (!key) {
        setError(
          "No stored document is available. Open the original record to check this file.",
        );
        setLoading(false);
      } else
        medicalArtifactsApi
          .getFileBlob(item.artifact._id!, key)
          .then((r) => {
            objectUrl = URL.createObjectURL(r.data);
            if (active) {
              setUrl(objectUrl);
              setMime(r.data.type || item.file.mimeType || "");
            }
          })
          .catch((e) => {
            if (active)
              setError(apiErrorMessage(e, "Could not load the document"));
          })
          .finally(() => {
            if (active) setLoading(false);
          });
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    item?.artifact._id,
    item?.file.s3Key,
    item?.file.filePath,
    item?.file.fileName,
  ]);
  const generate = async () => {
    if (!item?.artifact._id) return;
    setGenerating(true);
    setError("");
    try {
      await medicalArtifactsApi.generateEnglishTranslation(
        item.artifact._id,
        item.artifact.originalLanguage,
      );
      onRefresh();
      setVariant("english");
      setIndex(0);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not generate the English version"));
    } finally {
      setGenerating(false);
    }
  };
  const pdf = mime.includes("pdf") || /\.pdf$/i.test(item?.file.fileName || "");
  const image =
    mime.startsWith("image/") ||
    /\.(jpe?g|png|webp|svg)$/i.test(item?.file.fileName || "");
  const content = (
    <div
      className="mr-document-stage"
      style={{ minHeight: full ? "65vh" : undefined }}
    >
      {loading ? (
        <p role="status">Loading document…</p>
      ) : item?.file.structured ? (
        <div className="mr-structured-document">
          <h3>
            {variant === "english" ? "English · AI" : item.artifact.title}
          </h3>
          {variant === "english"
            ? (
                findReviewerTranslation(item.artifact as any, "en")?.items || []
              ).map((entry: any, i: number) => (
                <div key={i}>
                  <strong>{entry.label || entry.key}</strong>
                  <p>{entry.value}</p>
                </div>
              ))
            : Object.entries(item.artifact.data || {}).map(([key, value]) => (
                <div key={key}>
                  <strong>{key.replace(/_/g, " ")}</strong>
                  <p>{readable(value)}</p>
                </div>
              ))}
          {variant === "english" && (
            <small>AI translation · check against the original document.</small>
          )}
        </div>
      ) : url ? (
        image ? (
          <div className="mr-image-scroll">
            <img
              src={url}
              alt={item?.file.fileName || "Submitted medical document"}
              style={{ width: zoom + "%", maxWidth: "none" }}
            />
          </div>
        ) : mime.includes("pdf") ||
          /\.pdf$/i.test(item?.file.fileName || "") ? (
          <iframe src={url} title={item?.file.fileName || "Medical PDF"} />
        ) : (
          <p>
            Preview unavailable for this file type.{" "}
            <a href={url} target="_blank" rel="noreferrer">
              Open file
            </a>
          </p>
        )
      ) : (
        <p>
          {selectedFiles.length
            ? "Select a document"
            : "No " +
              (variant === "english"
                ? "English AI version"
                : "uploaded documents") +
              " available."}
        </p>
      )}
    </div>
  );
  return (
    <section
      ref={rootRef}
      className="mr-card mr-documents"
      aria-label="Medical documents"
    >
      <div className="mr-card-heading">
        <h2 title={item?.artifact.title}>
          {item?.artifact.title || "Documents"}
        </h2>
        <span>
          {selectedFiles.length
            ? `${Math.min(index + 1, selectedFiles.length)} of ${selectedFiles.length} files`
            : "No files"}
        </span>
      </div>
      <div className="mr-document-tools">
        <label>
          Version
          <select
            aria-label="Document version"
            value={variant}
            onChange={(e) => {
              setVariant(e.target.value);
              setIndex(0);
              setZoom(100);
            }}
          >
            <option value="original">Original</option>
            <option value="english">English · AI</option>
          </select>
        </label>
        <label>
          File
          <select
            aria-label="Document file"
            value={Math.min(index, Math.max(0, selectedFiles.length - 1))}
            onChange={(e) => {
              setIndex(+e.target.value);
              setZoom(100);
            }}
          >
            {selectedFiles.map((v, i) => (
              <option key={i} value={i}>
                {v.file.fileName || `File ${i + 1}`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {!full && content}
      <div className="mr-document-tools">
        <AppleButton
          variant="secondary"
          disabled={!url && !item?.file.structured}
          onClick={() => setFull(true)}
        >
          Open full screen
        </AppleButton>
        <label>
          Zoom
          <select
            aria-label="Document zoom"
            value={zoom}
            onChange={(e) => setZoom(+e.target.value)}
          >
            {[75, 100, 125, 150, 200].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </label>
        {variant === "original" && (
          <AppleButton
            variant="secondary"
            disabled={!item || generating}
            onClick={() => void generate()}
          >
            {generating ? "Generating…" : "English · AI"}
          </AppleButton>
        )}
        {item && (
          <a href={`/admin/medical-artifacts/${item.artifact._id}`}>
            Original record
          </a>
        )}
      </div>
      {full && pdf && url ? (
        <Suspense fallback={<p role="status">Loading PDF viewer…</p>}>
          <PdfPreview
            name={item?.file.fileName || "Medical PDF"}
            url={url}
            onClose={() => setFull(false)}
          />
        </Suspense>
      ) : (
        full && (
          <ResponsiveModal
            isOpen
            onClose={() => setFull(false)}
            title={
              (variant === "english" ? "English · AI — " : "Original — ") +
              (item?.file.fileName || "Document")
            }
            size="full"
          >
            {content}
            <label>
              Zoom
              <select
                aria-label="Full screen document zoom"
                value={zoom}
                onChange={(e) => setZoom(+e.target.value)}
              >
                {[75, 100, 125, 150, 200].map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </label>
          </ResponsiveModal>
        )
      )}
    </section>
  );
}
