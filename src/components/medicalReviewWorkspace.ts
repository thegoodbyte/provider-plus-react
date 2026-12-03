import { MedicalReviewRequest } from "../types";
import {
  getMedicalReviewClientName,
  getMedicalReviewClientDisplayId,
  formatMedicalReviewRequestSummary,
} from "./MedicalReviewRequestsPage.helpers";
export type ReviewMethod = "not_routed" | "whatsapp" | "review_link" | "direct";
export type ReviewOutcome =
  | "pending"
  | "approved"
  | "info"
  | "declined"
  | "other";
export const methodLabels = {
  not_routed: "Not routed",
  whatsapp: "WhatsApp",
  review_link: "Review link",
  direct: "Direct",
};
export const outcomeLabels = {
  pending: "Pending",
  approved: "Approved",
  info: "More info needed",
  declined: "Declined",
  other: "Other / archived",
};
export const methodOf = (r: MedicalReviewRequest): ReviewMethod => {
  if (r.reviewMethod) return r.reviewMethod;
  if (r.advisorResponseMethod)
    return r.advisorResponseMethod === "whatsapp_reply"
      ? "whatsapp"
      : "review_link";
  if (r.reviewChannel === "whatsapp") return "whatsapp";
  // "internal" is a default, not evidence of a direct decision.
  if (
    r.reviewDecision &&
    r.decisionHistory?.some(
      (e) => e.actualActorRole === "admin" && e.accessType === "authenticated",
    )
  )
    return "direct";
  return "not_routed";
};
export const outcomeOf = (r: MedicalReviewRequest): ReviewOutcome => {
  if (["approved", "caution"].includes(r.status)) return "approved";
  if (r.status === "needs_resubmission") return "info";
  if (["rejected", "wont_do"].includes(r.status)) return "declined";
  if (
    ["not_sent", "sent", "pending", "in_review", "awaiting_whatsapp"].includes(
      r.status,
    )
  )
    return "pending";
  return "other";
};
export const advisorReplyStatusLabel = "Advisor replied · confirm";

export const isAdvisorReplyAwaitingConfirmation = (r: MedicalReviewRequest) =>
  Boolean(r.advisorAnswer && !r.reviewDecision) &&
  outcomeOf(r) === "pending" &&
  methodOf(r) !== "direct";

export const detailedStatus = (r: MedicalReviewRequest) => {
  const group = outcomeOf(r);
  if (group === "pending" && methodOf(r) === "direct")
    return "Awaiting your decision";
  if (isAdvisorReplyAwaitingConfirmation(r)) return advisorReplyStatusLabel;
  return (
    (
      {
        approved: "OK",
        caution: "OK with caution",
        needs_resubmission: "More information needed",
        rejected: "Declined",
        wont_do: "Won’t do",
        not_sent: "Not sent yet",
        sent: "Awaiting advisor",
        pending: "Awaiting advisor",
        in_review: "Awaiting advisor",
        awaiting_whatsapp: "Awaiting advisor",
        completed: "Completed / archived",
      } as Record<string, string>
    )[r.status] ||
    r.status ||
    "Unknown"
  );
};
export const recordId = (v: any): string =>
  typeof v === "string" ? v : v?._id || "";
export const clientName = (r: MedicalReviewRequest) =>
  getMedicalReviewClientName(r);
export const clientNumber = (r: MedicalReviewRequest) =>
  getMedicalReviewClientDisplayId(r);
export const documentTitle = (r: MedicalReviewRequest) =>
  ((r.artifactIds || []).find((a) => typeof a === "object") as any)?.title ||
  formatMedicalReviewRequestSummary(r) ||
  r.requestType?.replace(/_/g, " ") ||
  "Medical document";
export const retreatLabel = (r: MedicalReviewRequest) =>
  typeof r.retreatId === "object" && r.retreatId
    ? r.retreatId.retreatCode ||
      r.retreatId.code ||
      r.retreatId.name ||
      "Unknown retreat"
    : "Unknown retreat";
export const assigneeName = (r: MedicalReviewRequest): string =>
  typeof r.assignedToUserId === "object" && r.assignedToUserId
    ? [r.assignedToUserId.firstName, r.assignedToUserId.lastName]
        .filter(Boolean)
        .join(" ") || r.assignedToUserId.email || r.assignedTo || "Unassigned"
    : r.assignedTo || "Unassigned";
export const displayTime = (value?: string | Date) =>
  value && Number.isFinite(+new Date(value))
    ? new Date(value).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        year: "numeric",
      })
    : "—";
/** Fixed compact order, preserving the browser-local timezone used by displayTime. */
export const compactSentTime = (value?: string | Date) => {
  if (!value || !Number.isFinite(+new Date(value))) return null;
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return {
    date: `${pad(date.getMonth() + 1)}.${pad(date.getDate())}.${pad(date.getFullYear() % 100)}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    iso: date.toISOString(),
  };
};
export const assigneeInitials = (r: MedicalReviewRequest) => {
  const name = assigneeName(r).trim();
  if (!name || name === "Unassigned") return "";
  const parts = name.split(/\s+/).filter(Boolean);
  // An email-only legacy assignment should still be distinguishable from unassigned.
  if (name.includes("@")) return name.split("@")[0].split(/[._-]+/).filter(Boolean).slice(0, 2).map(p => Array.from(p)[0]).join("").toLocaleUpperCase();
  return [parts[0], ...(parts.length > 1 ? [parts[parts.length - 1]] : [])]
    .map(p => Array.from(p)[0]).join("").toLocaleUpperCase();
};
export const sentTime = (r: MedicalReviewRequest) =>
  r.advisorSentAt || r.whatsappSentAt || r.sentForReviewAt;
export const isNotSentYet = (r: MedicalReviewRequest) =>
  (r.status === "not_sent" || r.status === "pending") &&
  methodOf(r) !== "direct" &&
  !r.reviewDecision && !r.advisorAnswer &&
  r.advisorDeliveryStatus !== "sent" &&
  !r.advisorSentAt && !r.whatsappSentAt &&
  (r.whatsappStatus == null || r.whatsappStatus === "not_sent") &&
  (r.advisorDeliveryStatus === "unsent" || !r.sentForReviewAt);
export const matchesWorkspaceSearch = (
  r: MedicalReviewRequest,
  search: string,
) =>
  [
    clientName(r),
    clientNumber(r),
    r.display_id,
    r.bookingContext?.number,
    r.bookingContext?.id,
    retreatLabel(r),
    documentTitle(r),
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase()
    .includes(search.trim().toLocaleLowerCase().replace(/^#/, ""));
export function workspaceCounts(rows: MedicalReviewRequest[]) {
  const methods: Record<string, number> = {
    all: rows.length,
    not_routed: 0,
    whatsapp: 0,
    review_link: 0,
    direct: 0,
  };
  const outcomes: Record<string, number> = {
    all: rows.length,
    pending: 0,
    not_sent: 0,
    advisor_replied: 0,
    approved: 0,
    info: 0,
    declined: 0,
    other: 0,
  };
  rows.forEach((r) => {
    methods[methodOf(r)]++;
    outcomes[outcomeOf(r)]++;
    if (isNotSentYet(r)) outcomes.not_sent++;
    if (isAdvisorReplyAwaitingConfirmation(r)) outcomes.advisor_replied++;
  });
  return { methods, outcomes };
}

export const reviewTypes: Record<string, { label: string; codes: string[] }> = {
  all: { label: "All types", codes: [] },
  ekg: { label: "EKG", codes: ["ekg", "ekg_review", "ceremony_ekg_review", "ceremony_ekg", "both"] },
  liver: { label: "Liver panel", codes: ["liver", "liver_panel", "liver_panel_review", "both"] },
  blood: { label: "Blood / electrolytes", codes: ["blood", "blood_panel", "blood_test", "electrolytes"] },
  medication: { label: "Medications form", codes: ["meds", "medication", "medications", "medications_form", "medication_list", "medications_review"] },
  questionnaire: { label: "Medical questionnaire", codes: ["questionnaire", "questionnaire_review", "medical_questionnaire"] },
  psych: { label: "Psych screening", codes: ["psych_screening", "psychiatric_screening", "psychological_screening"] },
};

export function matchesReviewType(request: MedicalReviewRequest, type: string) {
  if (!Object.prototype.hasOwnProperty.call(reviewTypes, type) || type === "all") return true;
  const artifacts = (request.artifactIds || []).flatMap(artifact =>
    typeof artifact === "object" && artifact ? [artifact.artifactType, artifact.documentType] : [],
  );
  return [request.requestType, request.documentType, request.artifactSnapshot?.documentType, ...artifacts]
    .some(value => reviewTypes[type].codes.includes(String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_")));
}
