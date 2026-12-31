import { MedicalReviewAssignment } from './MedicalReviewAssignment';
import { reviewTypeMismatch } from './entryDocumentType';
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MedicalReviewRequest } from "../types";
import { medicalReviewRequestsApi } from "../services/api";
import { User } from "../services/usersApi";
import AppleButton from "./AppleButton";
import { Card } from "./ui";
import MedicalReviewDocumentViewer from "./MedicalReviewDocumentViewer";
import MedicalAdvisorHandoff from "./MedicalAdvisorHandoff";
import MedicalReviewClientMessages from "./MedicalReviewClientMessages";
import MedicalReviewClientComposer from "./MedicalReviewClientComposer";
import MedicalReviewFollowUpButton from "./MedicalReviewFollowUpButton";
import MrrWhatsappDownloadButton from "./MrrWhatsappDownloadButton";
import MedicalReviewBookingLink from "./MedicalReviewBookingLink";
import { MedicalReviewAuditTrail } from "./MedicalReviewAuditTrail";
import {
  medicalReviewDecisionOptions,
  medicalReviewDecisionLabels,
} from "./MedicalReviewRequestsPage.helpers";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import {
  assigneeName,
  clientName,
  clientNumber,
  detailedStatus,
  displayTime,
  methodOf,
  recordId,
  retreatLabel,
  sentTime,
} from "./medicalReviewWorkspace";
export default function MedicalReviewAdminDetail({
  request,
  advisors,
  role,
  onSaved,
  onRefresh,
  backHref,
}: {
  request: MedicalReviewRequest;
  advisors: User[];
  role: string;
  onSaved: (r: MedicalReviewRequest) => void;
  onRefresh: () => void;
  backHref: string;
}) {
  const [fileReviews, setFileReviews] = useState(request.fileReviews);
  const [messagesRefresh, setMessagesRefresh] = useState(0);
  const [decision, setDecision] = useState(request.reviewDecision || ""),
    [notes, setNotes] = useState(
      request.medicalStaffNotes ||
        request.overallNotes ||
        request.reviewNotes ||
        "",
    ),
    [reason, setReason] = useState(request.wontDoReason || ""),
    [reasonNote, setReasonNote] = useState(request.wontDoNote || ""),
    [method, setMethod] = useState(methodOf(request)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    setMethod(methodOf(request));
  }, [
    request.reviewMethod,
    request.advisorResponseMethod,
    request.reviewChannel,
  ]);
  const saveMethod = async () => {
    if (method === "not_routed") return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      onSaved(
        (
          await medicalReviewRequestsApi.setReviewMethod(
            request._id!,
            method,
            request.updatedAt,
          )
        ).data,
      );
      setNotice("Review method saved. No message was sent.");
    } catch (e) {
      setError(apiErrorMessage(e, "Could not save method. Refresh and retry."));
    } finally {
      setBusy(false);
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !decision || methodOf(request) === "not_routed") return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      onSaved(
        (
          await medicalReviewRequestsApi.review(request._id!, {
            reviewDecision: decision as any,
            medicalStaffNotes: notes,
            fileReviews,
            expectedUpdatedAt: request.updatedAt,
            ...(decision === "WONT_DO"
              ? { wontDoReason: reason as any, wontDoNote: reasonNote }
              : {}),
          })
        ).data,
      );
      setNotice("Final decision saved.");
    } catch (e) {
      setError(
        apiErrorMessage(e, "Could not save decision. Refresh and retry."),
      );
    } finally {
      setBusy(false);
    }
  };
  const answer = request.advisorAnswer;
  const advisorHandoff = (
    <MedicalAdvisorHandoff
      request={request}
      role={role}
      advisors={advisors}
      onSaved={onSaved}
      hideMethodControls
    />
  );
  const events = [
    {
      label: "Document submitted",
      at: (
        (request.artifactIds || []).find((a) => typeof a === "object") as any
      )?.receivedAt,
    },
    {
      label: "Client submission notification sent",
      at: request.clientSubmissionNotificationSentAt,
    },
    ...((request.advisorHandoffHistory || []) as any[]).map((e) => ({
      label: `${e.action === "mark_sent" ? "Marked sent to advisor" : "Review method changed"} · ${e.method} · ${e.actor || ""}`,
      at: e.at,
    })),
    {
      label: `Advisor answer · ${answer?.answeredBy || ""}`,
      at: answer?.answeredAt,
    },
    ...(request.decisionHistory || []).map((e) => ({
      label: `Final decision · ${e.decision || e.status} · ${e.actualActorName || e.reviewedBy || "Unknown actor"}`,
      at: e.reviewedAt,
    })),
  ]
    .filter((e) => e.at)
    .sort((a, b) => +new Date(a.at!) - +new Date(b.at!));
  const canDecide = ["admin", "medical_staff"].includes(role);
  const mismatches = new Set<string>();
  const sourceArtifacts = new Map<string, string>();
  if (canDecide) {
    for (const artifact of [request.medicalArtifactId, ...(request.artifactIds || [])]) {
      const id = recordId(artifact);
      if (id) {
        if (artifact && typeof artifact === 'object') {
          const mismatch = reviewTypeMismatch(artifact, request.requestType);
          if (mismatch) mismatches.add(mismatch);
        }
        sourceArtifacts.set(id, (typeof artifact === "object" && artifact?.title) || sourceArtifacts.get(id) || "");
      }
    }
  }
  return (
    <article
      className="mr-review-detail"
      aria-label={`MRR ${request.display_id || ""}`}
    >
      <header className="mr-detail-header">
        <Link to={backHref} className="mr-back">
          ‹ Reviews
        </Link>
        <AppleButton
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setError("");
            onRefresh();
          }}
        >
          Refresh review
        </AppleButton>
        <span className="mr-eyebrow">MRR #{request.display_id || "—"}</span>
        <div>
          <h1>
            <Link to={`/admin/medical/${recordId(request.clientId)}`}>
              {clientName(request)}
            </Link>
          </h1>
          <span className={`mr-badge mr-status-${request.status}`}>
            {detailedStatus(request)}
          </span>
        </div>
        <p>
          <Link to={`/admin/medical/${recordId(request.clientId)}`}>
            Client #{clientNumber(request) || "—"}
          </Link>
          {request.bookingContext && (
            <>
              {" "}
              ·{" "}
              <Link to={`/admin/bookings/${request.bookingContext.id}`}>
                Booking #{request.bookingContext.number || "—"}
              </Link>
            </>
          )}{" "}
          · {retreatLabel(request)}
        </p>
        {Array.from(mismatches, message => <p key={message} className="font-semibold text-amber-900">{message}</p>)}
        {canDecide && (sourceArtifacts.size ? (
          <ul aria-label="Original artifacts" className="flex flex-wrap gap-x-4 gap-y-2">
            {Array.from(sourceArtifacts, ([id, title], index) => (
              <li key={id} className="min-w-0 break-words">
                <Link className="underline" to={`/admin/medical-artifacts/${encodeURIComponent(id)}`}>
                  {sourceArtifacts.size === 1 ? "Original artifact" : `Original artifact ${index + 1}`}
                  {title && ` · ${title}`}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p>No original artifact linked.</p>)}
      </header>
      <MedicalReviewAssignment request={request} advisors={advisors} role={role} onSaved={onSaved} />
      <Card className="mr-card mr-metadata">
        <div>
          <span>Assigned to</span>
          <strong>{assigneeName(request)}</strong>
        </div>
        <div>
          <span>Submitted</span>
          <strong>{displayTime(request.requestedAt)}</strong>
        </div>
        <div>
          <span>Sent</span>
          <strong>{displayTime(sentTime(request))}</strong>
        </div>
        <div>
          <span>Decided</span>
          <strong>{displayTime(request.reviewedAt)}</strong>
        </div>
      </Card>
      <div className="mr-detail-columns">
        <MedicalReviewDocumentViewer request={request} onRefresh={onRefresh} />
        <div className="mr-review-controls">
          <Card className="mr-card">
            <h2>How is this reviewed?</h2>
            <div
              className="mr-route-options"
              role="group"
              aria-label="Review method"
            >
              {(
                [
                  [
                    "whatsapp",
                    "A",
                    "WhatsApp",
                    "Send the document · record the advisor’s reply",
                  ],
                  [
                    "review_link",
                    "B",
                    "Review link",
                    "Advisor answers online · you confirm",
                  ],
                  [
                    "direct",
                    "C",
                    "Direct",
                    "You decide, without an external handoff",
                  ],
                ] as const
              ).map(([value, letter, label, description]) => (
                <AppleButton
                  key={value}
                  variant="secondary"
                  aria-pressed={method === value}
                  disabled={busy || !canDecide}
                  onClick={() => setMethod(value)}
                  className="mr-route-option"
                >
                  <span>{letter}</span>
                  <div>
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </div>
                </AppleButton>
              ))}
            </div>
            {method !== methodOf(request) && (
              <div className="mr-action-row">
                <AppleButton disabled={busy} onClick={() => void saveMethod()}>
                  Save review method
                </AppleButton>
                <p>The change keeps the previous response and history.</p>
              </div>
            )}
            {methodOf(request) === "direct" ? (
              <p>
                You record the final decision below. No advisor message is sent.
              </p>
            ) : methodOf(request) === "not_routed" ? (
              <p>Choose and save a review method to continue.</p>
            ) : (
              <>
                {!answer && advisorHandoff}
                <MrrWhatsappDownloadButton
                  requestId={request._id!}
                  requestNumber={request.display_id}
                  onError={setError}
                />
              </>
            )}
          </Card>
          {answer && (
            <Card className="mr-card mr-advisor-answer">
              <h2>Advisor response</h2>
              <strong>
                {medicalReviewDecisionLabels[
                  answer.decision as keyof typeof medicalReviewDecisionLabels
                ] || answer.decision}
              </strong>
              <p>{answer.notes}</p>
              {advisorHandoff}
              {answer.fileReviews?.map((file, index) => (
                <p key={index}>
                  {file.fileName || file.fileKey || "Document"}:{" "}
                  {file.decision || "No result"}
                  {file.notes ? " — " + file.notes : ""}
                </p>
              ))}
              <small>
                {answer.answeredBy} · {displayTime(answer.answeredAt)}
              </small>
              <p>
                {request.reviewDecision
                  ? "Final staff decision recorded below."
                  : "Awaiting your final confirmation. This answer does not clear the booking."}
              </p>
              {!request.reviewDecision && (
                <AppleButton
                  variant="secondary"
                  onClick={() => {
                    setDecision(answer.decision);
                    setFileReviews(answer.fileReviews || []);
                    setNotes(answer.notes);
                    setReason(answer.wontDoReason || "");
                    setReasonNote(answer.wontDoNote || "");
                  }}
                >
                  Use advisor answer
                </AppleButton>
              )}
            </Card>
          )}
          <Card className="mr-card">
            <form onSubmit={save}>
              <h2>Final approval</h2>
              <fieldset disabled={busy || !canDecide}>
                <legend className="sr-only">Final decision</legend>
                <div className="mr-decisions">
                  {medicalReviewDecisionOptions.map((v) => (
                    <AppleButton
                      key={v}
                      type="button"
                      variant="secondary"
                      aria-pressed={decision === v}
                      className={`mr-decision-${v.replace(/\W/g, "")}`}
                      onClick={() => setDecision(v)}
                    >
                      {v === "caution"
                        ? "OK with caution"
                        : medicalReviewDecisionLabels[v]}
                    </AppleButton>
                  ))}
                </div>
                {decision === "WONT_DO" ? (
                  <>
                    <label>
                      Reason
                      <select
                        required
                        value={reason}
                        onChange={(e) => setReason(e.target.value as any)}
                      >
                        <option value="">Choose reason</option>
                        {[
                          ["duplicate", "Duplicate"],
                          ["not_relevant", "Not relevant"],
                          ["mistake", "Created by mistake"],
                          ["no_longer_needed", "No longer needed"],
                          ["test_request", "Test request"],
                          ["other", "Other"],
                        ].map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    {reason === "other" && (
                      <label>
                        Explain other reason
                        <textarea
                          required
                          minLength={2}
                          value={reasonNote}
                          onChange={(e) => setReasonNote(e.target.value)}
                        />
                      </label>
                    )}
                  </>
                ) : null}
                <label>
                  Review notes · private
                  <textarea
                    required={decision !== "WONT_DO"}
                    minLength={decision !== "WONT_DO" ? 2 : undefined}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={4}
                    placeholder="Record the decision and any conditions"
                  />
                </label>
              </fieldset>
              <AppleButton
                type="submit"
                disabled={
                  busy ||
                  !canDecide ||
                  !decision ||
                  methodOf(request) === "not_routed" ||
                  method !== methodOf(request)
                }
                className="mr-save"
              >
                {busy ? "Saving…" : "Save decision"}
              </AppleButton>
            </form>
          </Card>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <Card className="mr-card">
            <h2>Activity</h2>
            <ol className="mr-timeline">
              {events.map((e, i) => (
                <li key={i}>
                  <strong>{e.label}</strong>
                  <time>{displayTime(e.at)}</time>
                </li>
              ))}
              {!events.length && <li>No activity times recorded.</li>}
            </ol>
            <details>
              <summary>Detailed approval audit</summary>
              <MedicalReviewAuditTrail request={request} />
            </details>
          </Card>
          <Card className="mr-card">
            {role === "admin" && <MedicalReviewClientComposer key={request._id} request={request} onSaved={onSaved} onEmailed={() => { setMessagesRefresh(value => value + 1); onRefresh(); }} />}
            <details>
              <summary>
                Client messages · notified{" "}
                {request.clientNotificationCount || 0} times
              </summary>
              <AppleButton
                variant="secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await medicalReviewRequestsApi.notifySubmission(
                      request._id!,
                    );
                    onRefresh();
                    setNotice("Client submission notification processed.");
                  } catch (e) {
                    setError(apiErrorMessage(e, "Could not notify client"));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Notify client of submission
              </AppleButton>
              <MedicalReviewClientMessages
                requestId={request._id!}
                refreshKey={(request.clientNotificationCount || 0) + messagesRefresh}
              />
            </details>
          </Card>
          <Card className="mr-card">
            <details>
              <summary>More review tools</summary>
              <div className="mr-action-row">
                <Link to={`/admin/medical-review-requests/${request._id}/edit`}>
                  Edit review and assignment
                </Link>
                <Link
                  to={`/admin/medical-review-requests/${request._id}?view=tools`}
                >
                  Full medical context and existing tools
                </Link>
                <MedicalReviewFollowUpButton
                  request={request}
                  onSaved={async (changes) => {
                    onSaved({ ...request, ...changes });
                    setBusy(true);
                    try {
                      onSaved(
                        (
                          await medicalReviewRequestsApi.getOne(request._id!, {
                            suppressGlobalError: true,
                          })
                        ).data,
                      );
                    } catch {
                      setError(
                        "Follow-up saved. Refresh the review before changing its decision.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </div>
              <MedicalReviewBookingLink
                prefix="/admin"
                requestId={request._id!}
                onLinked={async () => onRefresh()}
              />
            </details>
          </Card>
        </div>
      </div>
    </article>
  );
}
