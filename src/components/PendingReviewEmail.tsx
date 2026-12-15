import React, { useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Mail } from "lucide-react";
import {
  medicalReviewRequestsApi as api,
  PendingEmailPreview,
} from "../services/api";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import AppleButton from "./AppleButton";
import Modal from "./ui/Modal";

const initial = { subject: "", body: "", translate: false };
const field =
  "mt-1 block w-full rounded-lg border border-gray-300 p-3 text-base font-normal";
export default function PendingReviewEmail() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState<PendingEmailPreview>();
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const pause = useRef(false);
  const rows = preview?.recipients || [];
  const remaining = rows.filter((r) => r.status === "ready");
  const complete = started && !remaining.length && !busy;
  function close() {
    if (lock.current) return;
    setOpen(false);
    setDraft(initial);
    setPreview(undefined);
    setError("");
    setStarted(false);
  }
  async function review() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      setPreview((await api.previewPendingEmail(draft)).data);
    } catch (e) {
      setError(
        apiErrorMessage(
          e,
          draft.translate
            ? "Could not prepare translations. Nothing was sent. Check AI settings or try again."
            : "Could not prepare your email. Nothing was sent.",
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function send() {
    if (lock.current || !preview?.id) return;
    pause.current = false;
    lock.current = true;
    setBusy(true);
    setStarted(true);
    setError("");
    try {
      for (const row of remaining) {
        if (pause.current) break;
        const { data } = await api.sendPendingEmail(preview.id, row.clientId);
        setPreview(
          (prev) =>
            prev && {
              ...prev,
              recipients: prev.recipients.map((r) =>
                r.clientId === row.clientId ? { ...r, status: data.status } : r,
              ),
            },
        );
      }
    } catch (e) {
      setError(
        apiErrorMessage(
          e,
          "Sending paused. Resume to check the last attempt and continue.",
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <AppleButton variant="secondary" onClick={() => setOpen(true)}>
        <Mail size={17} aria-hidden="true" className="mr-2" />
        Email pending clients
      </AppleButton>
      {open &&
        createPortal(
          <Modal
            open
            size="lg"
            title={
              started
                ? "Delivery results"
                : preview
                  ? "Review email"
                  : "Email pending clients"
            }
            onClose={close}
            footer={
              <>
                {busy && started && (
                  <AppleButton
                    variant="ghost"
                    onClick={() => {
                      pause.current = true;
                    }}
                  >
                    Pause
                  </AppleButton>
                )}
                {!started && preview && (
                  <AppleButton
                    variant="ghost"
                    onClick={() => {
                      setPreview(undefined);
                      setError("");
                    }}
                  >
                    Edit
                  </AppleButton>
                )}
                {!preview ? (
                  <AppleButton
                    disabled={
                      busy || !draft.subject.trim() || !draft.body.trim()
                    }
                    onClick={review}
                  >
                    {busy ? "Preparing…" : "Preview email"}
                  </AppleButton>
                ) : complete || !rows.length ? (
                  <AppleButton onClick={close}>Done</AppleButton>
                ) : (
                  <AppleButton disabled={busy} onClick={send}>
                    {busy
                      ? "Sending…"
                      : started
                        ? "Resume"
                        : preview.safety
                          ? `Send ${remaining.length} to test inbox`
                          : `Send to ${remaining.length} ${remaining.length === 1 ? "client" : "clients"}`}
                  </AppleButton>
                )}
              </>
            }
          >
            <div className="space-y-4 text-sm text-gray-800">
              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 p-3 text-red-800"
                >
                  {error}
                </p>
              )}
              {!preview ? (
                <>
                  <p>
                    One private email per client with a pending medical review
                    across all retreats. Queue filters do not apply.
                  </p>
                  <label className="block font-semibold">
                    Subject
                    <input
                      className={field}
                      disabled={busy}
                      maxLength={180}
                      value={draft.subject}
                      onChange={(e) =>
                        setDraft({ ...draft, subject: e.target.value })
                      }
                    />
                  </label>
                  <label className="block font-semibold">
                    Message
                    <textarea
                      className={field}
                      rows={7}
                      disabled={busy}
                      maxLength={5000}
                      value={draft.body}
                      onChange={(e) =>
                        setDraft({ ...draft, body: e.target.value })
                      }
                    />
                  </label>
                  <label className="flex items-start gap-3 font-semibold">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4"
                      checked={draft.translate}
                      disabled={busy}
                      onChange={(e) =>
                        setDraft({ ...draft, translate: e.target.checked })
                      }
                    />
                    Translate into each client’s language with AI
                  </label>
                  <p>
                    {draft.translate
                      ? "Write in English. AI receives only your subject and message for translation. Review each version before sending."
                      : "Everyone receives the original message."}{" "}
                    Keep it general. Leave out personal and medical details.
                  </p>
                </>
              ) : (
                <>
                  {preview.safety && (
                    <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
                      Test mode is on. Emails go to the test inbox only.
                    </p>
                  )}
                  <p role="status" className="font-semibold">
                    {started
                      ? `${rows.length - remaining.length} of ${rows.length} processed`
                      : rows.length
                        ? `${rows.length} ${rows.length === 1 ? "recipient" : "recipients"} across all retreats`
                        : "No eligible clients with pending reviews."}
                  </p>
                  {started && (
                    <p>
                      {["sent", "redirected", "failed", "skipped", "sending"]
                        .map((status) => {
                          const n = rows.filter(
                            (r) => r.status === status,
                          ).length;
                          return n
                            ? n +
                                " " +
                                (status === "sending" ? "unconfirmed" : status)
                            : "";
                        })
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {started && !complete && (
                    <p>
                      Keep this page open to finish this batch. Pausing takes
                      effect after the current email.
                    </p>
                  )}
                  {(preview.excluded.length > 0 || preview.missing > 0) && (
                    <p>
                      Skipped {preview.excluded.length + preview.missing}{" "}
                      unavailable, blacklisted or duplicate contacts.{" "}
                      {preview.excluded.join(", ")}
                    </p>
                  )}
                  {preview.fallback.length > 0 && (
                    <p className="break-words text-amber-900">
                      No active language recorded. English will be used for{" "}
                      {preview.fallback.join(", ")}.
                    </p>
                  )}
                  {rows.some((r) =>
                    ["failed", "sending"].includes(r.status),
                  ) && (
                    <p role="alert">
                      Check Sent emails before retrying failed or unconfirmed
                      deliveries.
                    </p>
                  )}
                  {rows.some((r) => r.status === "skipped") && (
                    <p>Skipped clients no longer match the preview.</p>
                  )}
                  {preview.versions.map((v) => {
                    const group = rows.filter((r) => r.code === v.code);
                    return (
                      <section
                        key={v.code}
                        className="space-y-2 break-words rounded-xl border border-gray-200 p-4"
                      >
                        <h3 className="font-semibold">
                          {v.language} · {group.length}
                        </h3>
                        <ul className="max-h-40 overflow-auto text-sm text-gray-600">
                          {group.map((r) => (
                            <li key={r.clientId}>
                              {r.email}
                              {started && (
                                <strong>
                                  {" "}
                                  ·{" "}
                                  {r.status === "sending"
                                    ? "unconfirmed"
                                    : r.status}
                                </strong>
                              )}
                            </li>
                          ))}
                        </ul>
                        <p className="border-t pt-3 font-semibold">
                          {v.subject}
                        </p>
                        <p className="whitespace-pre-wrap">{v.body}</p>
                      </section>
                    );
                  })}
                </>
              )}
            </div>
          </Modal>,
          document.body,
        )}
    </>
  );
}
