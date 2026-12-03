import { MedicalReviewGroup, MedicalReviewRequest, Retreat } from '../types';
import { medicalReviewStatusPriority } from './medicalReviewStatus';
import { methodOf } from './medicalReviewWorkspace';

export { medicalReviewStatusPriority } from './medicalReviewStatus';

export type MedicalReviewTypeFilter = 'all' | 'ekg' | 'liver' | 'both' | 'questionnaire' | 'general';

export const formatMedicalReviewCreatedAt = (
  value?: string | Date | null,
  locale?: string,
  timeZone?: string,
) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
};

export const sortMedicalReviewsPendingFirst = <T extends MedicalReviewRequest>(requests: T[]) => [...requests].sort((a, b) =>
  medicalReviewStatusPriority(a.status) - medicalReviewStatusPriority(b.status)
  || Number(b.display_id || 0) - Number(a.display_id || 0));

export const sortMedicalReviewPacketsByExpiry = <T extends MedicalReviewGroup>(groups: T[]) => [...groups].sort((a, b) => {
  const expiry = (group: MedicalReviewGroup) => {
    const timestamp = group.endDate ? new Date(group.endDate).getTime() : Number.POSITIVE_INFINITY;
    return Number.isNaN(timestamp) ? Number.POSITIVE_INFINITY : timestamp;
  };
  return expiry(a) - expiry(b) || String(a.title || '').localeCompare(String(b.title || ''));
});

const requestTypeGroups: Record<Exclude<MedicalReviewTypeFilter, 'all'>, string[]> = {
  ekg: ['ekg', 'ekg_review', 'ceremony_ekg_review'],
  liver: ['liver', 'liver_panel_review'],
  both: ['both'],
  questionnaire: ['questionnaire_review'],
  general: ['medical_question', 'general_clearance'],
};

const getStringDate = (value?: string | Date | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString().toLowerCase();
};

const parseLocalDate = (value: string) => {
  const [year, month, day] = value.split('-').map((part) => Number(part));
  if (!year || !month || !day) return NaN;
  return new Date(year, month - 1, day).getTime();
};

const getObjectText = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => getObjectText(item)).filter(Boolean).join(' ');
  return [
    value._id,
    value.id,
    value.display_id,
    value.bookingNumber,
    value.bookingHash,
    value.code,
    value.retreatCode,
    value.name,
    value.email,
    value.firstName,
    value.lastName,
    value.title,
    value.key,
    value.metadata ? getObjectText(value.metadata) : '',
  ].filter(Boolean).join(' ');
};

export const getReviewRequestFilterText = (request: MedicalReviewRequest & { clientName?: string; retreatName?: string; bookingName?: string; bookingNumber?: string }) => {
  const pieces = [
    request.display_id ? `#${request.display_id}` : '',
    request.clientName || '',
    request.retreatName || '',
    request.bookingName || '',
    request.bookingNumber || '',
    request.requestType || '',
    request.documentStage || '',
    request.documentType || '',
    request.source || '',
    request.status || '',
    request.reviewDecision || '',
    request.reviewNotes || '',
    request.medicalStaffNotes || '',
    request.overallNotes || '',
    request.assignedTo || '',
    request.assignedToEmail || '',
    request.artifactSnapshot?.documentStage || '',
    request.artifactSnapshot?.documentType || '',
    request.artifactSnapshot?.clientName || '',
    request.artifactSnapshot?.retreatName || '',
    request.artifactSnapshot?.fileName || '',
    request.artifactSnapshot?.notes || '',
    getObjectText((request as any).bookingId),
    getObjectText((request as any).bookingFlowItemId),
    getObjectText((request as any).artifactIds),
    getStringDate(request.requestedAt),
    getStringDate(request.reviewedAt),
    getStringDate(request.assignedDate),
    getStringDate(request.createdAt),
    getStringDate(request.decisionDate),
  ];

  return pieces.filter(Boolean).join(' ').toLowerCase();
};

export const matchesReviewRequestFilters = (
  request: MedicalReviewRequest & { clientName?: string; retreatName?: string },
  filters: {
    searchTerm?: string;
    typeFilter?: MedicalReviewTypeFilter;
    dateFrom?: string;
    dateTo?: string;
  },
) => {
  const search = String(filters.searchTerm || '').trim().toLowerCase();
  if (search && !getReviewRequestFilterText(request).includes(search)) {
    return false;
  }

  const typeFilter = filters.typeFilter || 'all';
  if (typeFilter !== 'all') {
    const requestType = String(request.requestType || '').toLowerCase();
    const documentType = String(request.documentType || request.artifactSnapshot?.documentType || '').toLowerCase();
    const documentStage = String(request.documentStage || request.artifactSnapshot?.documentStage || '').toLowerCase();
    const typeMatches = requestTypeGroups[typeFilter].some((value) => requestType.includes(value) || documentType.includes(value) || documentStage.includes(value));
    if (!typeMatches) return false;
  }

  const requestDate = request.requestedAt || request.reviewedAt || request.assignedDate || request.createdAt || request.decisionDate;
  const timestamp = requestDate ? new Date(requestDate).getTime() : NaN;
  if (filters.dateFrom) {
    const from = parseLocalDate(filters.dateFrom);
    if (!Number.isNaN(timestamp) && timestamp < from) return false;
  }
  if (filters.dateTo) {
    const to = parseLocalDate(filters.dateTo);
    if (!Number.isNaN(to)) {
      const endOfDay = to + (24 * 60 * 60 * 1000) - 1;
      if (!Number.isNaN(timestamp) && timestamp > endOfDay) return false;
    }
  }

  return true;
};

/** Keep current members visible; unfiled MRRs can be selected without stealing other packets' members. */
export const editablePacketRequests = <T extends MedicalReviewRequest>(requests: T[], selectedIds: string[], groupedIds: Set<string>, retreatId: string) => {
  const selected = new Set(selectedIds);
  return requests.filter(request => {
    const id = request._id || '';
    if (selected.has(id)) return true;
    if (groupedIds.has(id)) return false;
    const requestRetreatId = typeof request.retreatId === 'string' ? request.retreatId : request.retreatId?._id;
    return !retreatId || requestRetreatId === retreatId;
  });
};

export const getClientId = (request: Pick<MedicalReviewRequest, 'clientId'>): string => (
  typeof request.clientId === 'string' ? request.clientId : request.clientId?._id || ''
);

// PPVC-692: link to the medical-context client view (not the full admin
// client record) when in the advisor-facing /medical/... route, mirroring
// profileHref in MedicalReviewRequestsPage.tsx -- an advisor can't open
// /admin/medical/clients/:id.
export const getClientProfileHref = (request: Pick<MedicalReviewRequest, 'clientId'>, isMedicalRoute: boolean): string | undefined => {
  const clientId = getClientId(request);
  if (!clientId) return undefined;
  return `${isMedicalRoute ? '/medical/client' : '/admin/medical'}/${clientId}`;
};

export type WhatsappHandledRetreatGroup<T> = {
  retreatId: string;
  retreatName: string;
  startDate?: string;
  requests: T[];
};

// PPVC-695: holistic per-retreat overview of every MRR handled via
// WhatsApp -- retreats sorted soonest-first (undated retreats last),
// each retreat's requests sorted most-recently-sent first.
export const groupWhatsappHandledByRetreat = <T extends MedicalReviewRequest & { retreatName?: string }>(
  requests: T[],
  retreatOptions: Retreat[],
  filters: { searchTerm?: string; typeFilter?: MedicalReviewTypeFilter; dateFrom?: string; dateTo?: string } = {},
): Array<WhatsappHandledRetreatGroup<T>> => {
  const retreatCode = (retreat?: Retreat) => retreat?.retreatCode || retreat?.code || retreat?.name || 'Unknown Retreat';
  const retreatIdOf = (request: T) => (typeof request.retreatId === 'string' ? request.retreatId : request.retreatId?._id) || 'unknown';

  const handled = requests.filter((request) => methodOf(request) === 'whatsapp' && matchesReviewRequestFilters(request, filters));
  const byRetreat = new Map<string, WhatsappHandledRetreatGroup<T>>();
  handled.forEach((request) => {
    const retreatId = retreatIdOf(request);
    const existing = byRetreat.get(retreatId);
    if (existing) {
      existing.requests.push(request);
      return;
    }
    const retreatOption = retreatOptions.find((option) => option._id === retreatId);
    byRetreat.set(retreatId, {
      retreatId,
      retreatName: request.retreatName || retreatCode(retreatOption),
      startDate: retreatOption?.startDate ? String(retreatOption.startDate) : undefined,
      requests: [request],
    });
  });

  return Array.from(byRetreat.values())
    .map((group) => ({
      ...group,
      requests: [...group.requests].sort((a, b) => new Date(b.whatsappSentAt || 0).getTime() - new Date(a.whatsappSentAt || 0).getTime()),
    }))
    .sort((a, b) => {
      const aTime = a.startDate ? new Date(a.startDate).getTime() : Number.POSITIVE_INFINITY;
      const bTime = b.startDate ? new Date(b.startDate).getTime() : Number.POSITIVE_INFINITY;
      return aTime - bTime || a.retreatName.localeCompare(b.retreatName);
    });
};
