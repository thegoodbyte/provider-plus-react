import React from "react";
import { Brain, Droplets, UserRound } from "lucide-react";
import { MedicalReviewRequest } from "../types";
import { getMedicalDocumentType } from "./MedicalDocumentTypeIcon";
import { assigneeInitials, assigneeName, compactSentTime, matchesReviewType } from "./medicalReviewWorkspace";

export function ReviewAssignee({ request }: { request: MedicalReviewRequest }) {
  const name = assigneeName(request), initials = assigneeInitials(request);
  return <span className={`mr-assignee-avatar${initials ? "" : " mr-assignee-unassigned"}`} role="img" aria-label={name} title={name}>
    {initials || <UserRound size={18} aria-hidden="true" />}
  </span>;
}

export function ReviewDocumentIcons({ request }: { request: MedicalReviewRequest }) {
  const kinds = ["ekg", "liver", "blood", "medication", "questionnaire", "psych"].filter(type => matchesReviewType(request, type));
  const values = [request.documentType, request.requestType, request.artifactSnapshot?.documentType,
    ...(request.artifactIds || []).flatMap(a => typeof a === "object" && a ? [a.documentType, a.artifactType] : [])];
  const configs = kinds.length ? kinds.map(kind => kind === "blood"
    ? { label: "Blood / electrolytes", Icon: Droplets, className: "bg-red-50 text-red-700" }
    : kind === "psych" ? { label: "Psych screening", Icon: Brain, className: "bg-indigo-50 text-indigo-700" }
    : getMedicalDocumentType(kind === "medication" ? "medications" : kind)) : [getMedicalDocumentType(...values)];
  return <span className="mr-document-icons">{configs.map(({ label, Icon, className }) =>
    <span key={label} className={`mr-document-icon ${className}`} role="img" aria-label={label} title={label}><Icon size={22} aria-hidden="true" /></span>
  )}</span>;
}

export function ReviewSentTime({ value }: { value?: string | Date }) {
  const formatted = compactSentTime(value);
  return formatted ? <time className="mr-sent-time" dateTime={formatted.iso} title={new Date(formatted.iso).toLocaleString()}>
    <span>{formatted.date}</span><small>{formatted.time}</small>
  </time> : <>—</>;
}
