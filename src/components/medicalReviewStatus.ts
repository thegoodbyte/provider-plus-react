// PPVC-1095: pre-decision lifecycle is now not_sent -> sent -> pending (advisor
// engaged), followed by the unchanged final-decision statuses. `in_review` and
// `awaiting_whatsapp` are legacy/defensive values: the backend no longer writes
// either (awaiting_whatsapp folds into `sent`; in_review is kept in the backend
// enum only for old data), but this module must not crash or misclassify a
// record that still holds one, since a given environment may not have run the
// backfill migration yet.
export const medicalReviewStatuses = [
  'not_sent',
  'sent',
  'pending',
  'caution',
  'needs_resubmission',
  'approved',
  'rejected',
  'wont_do',
  'completed',
] as const;

export type NormalizedMedicalReviewStatus = typeof medicalReviewStatuses[number];

export const normalizeMedicalReviewStatus = (status?: string) =>
  String(status || '').trim().toLowerCase();

// Broad "pre-decision" bucket: nothing has been decided yet, regardless of
// whether it's been delivered to an advisor. This is what gates things like
// "can this review still be reset/reassigned" -- there's nothing to undo if no
// decision has been recorded, no matter which pre-decision stage it's sitting
// in. `in_review` is included defensively for old/unmigrated records only;
// live code no longer writes it.
const PRE_DECISION_STATUSES = ['not_sent', 'sent', 'pending', 'in_review'] as const;
const PRE_DECISION_STATUS_SET = new Set<string>(PRE_DECISION_STATUSES);

export const isPendingMedicalReviewStatus = (status?: string) =>
  PRE_DECISION_STATUS_SET.has(normalizeMedicalReviewStatus(status));

// For default-filter construction (e.g. MedicalReviewGroupPage's "show me
// what's awaiting review" default): the full pre-decision set INCLUDING the
// legacy `in_review` value, so old/unmigrated records don't silently vanish
// from a default view just because `in_review` isn't offered as a primary
// filter checkbox/option anymore.
export const preDecisionMedicalReviewStatuses: readonly string[] = PRE_DECISION_STATUSES;

// Narrow bucket: the advisor has actually engaged (review-link opened, or a
// WhatsApp reply is pending transcription) -- as opposed to merely "sent but
// nobody has looked at it yet". Use this where the UI specifically needs to
// know "is someone actively on this right now" rather than "is this undecided".
export const isAdvisorEngagedMedicalReviewStatus = (status?: string) =>
  normalizeMedicalReviewStatus(status) === 'pending';

// The unchanged final-decision statuses. Mirrors the backend's
// isFinalMedicalReviewStatus() helper (PPVC-1095).
const FINAL_DECISION_STATUSES = new Set<string>([
  'approved',
  'rejected',
  'caution',
  'needs_resubmission',
  'wont_do',
  'completed',
]);

export const isFinalMedicalReviewStatus = (status?: string) =>
  FINAL_DECISION_STATUSES.has(normalizeMedicalReviewStatus(status));

export const medicalReviewStatusPriority = (status?: string) => {
  const priority: Record<string, number> = {
    not_sent: 0,
    sent: 10,
    awaiting_whatsapp: 12, // legacy/defensive: folds into `sent`
    pending: 20,
    in_review: 25, // legacy/defensive: folds into `pending`
    caution: 30,
    needs_resubmission: 40,
    approved: 50,
    rejected: 60,
    wont_do: 70,
    completed: 80,
  };
  return priority[normalizeMedicalReviewStatus(status)] ?? 90;
};

export const compareMedicalReviewStatuses = (left?: string, right?: string) =>
  medicalReviewStatusPriority(left) - medicalReviewStatusPriority(right);

export const medicalReviewStatusPresentation: Record<string, {
  badgeClass: string;
  rowClass: string;
  icon: 'clock' | 'thumbs-up' | 'thumbs-down' | 'alert' | 'check';
}> = {
  not_sent: {
    badgeClass: 'border border-gray-200 bg-gray-100 text-gray-600',
    rowClass: 'border-l-4 border-l-gray-300 bg-white',
    icon: 'clock',
  },
  sent: {
    badgeClass: 'border border-indigo-200 bg-indigo-100 text-indigo-800',
    rowClass: 'border-l-4 border-l-indigo-400 bg-indigo-50/70',
    icon: 'clock',
  },
  // Legacy/defensive: folds into `sent` (no longer written by new code).
  awaiting_whatsapp: {
    badgeClass: 'border border-indigo-200 bg-indigo-100 text-indigo-800',
    rowClass: 'border-l-4 border-l-indigo-400 bg-indigo-50/70',
    icon: 'clock',
  },
  pending: {
    badgeClass: 'border border-blue-200 bg-blue-100 text-blue-800',
    rowClass: 'border-l-4 border-l-blue-500 bg-blue-50/80',
    icon: 'clock',
  },
  // Legacy/defensive: folds into `pending` (no longer written by new code).
  in_review: {
    badgeClass: 'bg-blue-100 text-blue-800',
    rowClass: 'border-l-4 border-l-sky-500 bg-sky-50/80',
    icon: 'clock',
  },
  caution: {
    badgeClass: 'bg-amber-100 text-amber-800',
    rowClass: 'border-l-4 border-l-amber-500 bg-amber-50/90',
    icon: 'alert',
  },
  needs_resubmission: {
    badgeClass: 'bg-orange-100 text-orange-800',
    rowClass: 'border-l-4 border-l-orange-500 bg-orange-50/80',
    icon: 'alert',
  },
  approved: {
    badgeClass: 'bg-green-100 text-green-800',
    rowClass: 'border-l-4 border-l-green-500 bg-green-50/80',
    icon: 'thumbs-up',
  },
  rejected: {
    badgeClass: 'bg-red-100 text-red-800',
    rowClass: 'border-l-4 border-l-red-500 bg-red-50/80',
    icon: 'thumbs-down',
  },
  wont_do: {
    badgeClass: 'bg-slate-100 text-slate-700',
    rowClass: 'border-l-4 border-l-slate-400 bg-slate-50',
    icon: 'check',
  },
  completed: {
    badgeClass: 'bg-gray-100 text-gray-800',
    rowClass: 'border-l-4 border-l-gray-400 bg-gray-50',
    icon: 'check',
  },
};

export const getMedicalReviewStatusPresentation = (status?: string) =>
  medicalReviewStatusPresentation[normalizeMedicalReviewStatus(status)] || {
    badgeClass: 'bg-gray-100 text-gray-700',
    rowClass: 'bg-white',
    icon: 'clock' as const,
  };

// Human-readable labels, shared across the admin status filters, badges and
// checkbox lists so they can't drift from each other again (PPVC-1095 found
// two dropdowns that had already fallen out of sync).
export const medicalReviewStatusLabels: Record<string, string> = {
  not_sent: 'Not sent',
  sent: 'Sent, awaiting response',
  awaiting_whatsapp: 'Awaiting WhatsApp response',
  pending: 'Pending (opened)',
  in_review: 'In review',
  caution: 'Caution',
  needs_resubmission: 'Needs resubmission',
  approved: 'Approved',
  rejected: 'Rejected',
  wont_do: 'Won’t do',
  completed: 'Completed',
};

export const getMedicalReviewStatusLabel = (status?: string) => {
  const normalized = normalizeMedicalReviewStatus(status);
  return medicalReviewStatusLabels[normalized] || (status ? String(status).replace(/_/g, ' ') : 'Unknown');
};
