import { MedicalReviewRequest } from '../types';
export const recordId = (value: any): string => typeof value === 'string' ? value : String(value?._id || value?.id || '');
export function usableAdvisorLink(link: any, request: MedicalReviewRequest, now = Date.now()): boolean {
  const advisorId = recordId(request.assignedToUserId);
  return Boolean(advisorId && link?.url && recordId(link.medicalReviewRequestId) === request._id &&
    recordId(link.reviewerUserId) === advisorId && !link.revokedAt &&
    !['revoked', 'expired'].includes(link.status) &&
    (link.expiresAt == null || +new Date(link.expiresAt) > now));
}
