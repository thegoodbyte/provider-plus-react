import { MedicalReviewRequest, MedicalReviewGroup, Retreat } from "../types";

/** Retreat dates are calendar dates (clock times are stored separately). */
export function medicalReviewToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function retreatEndDay(value: unknown): string | null {
  if (!value || !(typeof value === "string" || value instanceof Date)) return null;
  if (typeof value === "string") {
    const prefix = value.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (!prefix) return null;
    const day = new Date(prefix + "T00:00:00Z");
    if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== prefix) return null;
  }
  const date = new Date(value);
  return Number.isFinite(+date) ? date.toISOString().slice(0, 10) : null;
}
function resolveRetreat(value: any, options: Retreat[]) {
  const id = typeof value === "string" ? value : value?._id;
  const populated = value && typeof value === "object" ? value : null;
  return populated?.endDate || populated?.dates?.endDate ? populated : options.find(option => option._id === id) || populated;
}
export function isCurrentOrFutureRetreat(retreat: any, today = medicalReviewToday()): boolean {
  const end = retreatEndDay(retreat?.endDate) || retreatEndDay(retreat?.dates?.endDate);
  // Missing linkage/dates are not evidence a review is historical.
  return !end || end >= today;
}
export const isFutureMedicalReview = (request: MedicalReviewRequest, today: string, retreats: Retreat[] = []) =>
  isCurrentOrFutureRetreat(resolveRetreat(request.retreatId, retreats), today);
export const isFutureMedicalReviewGroup = (group: MedicalReviewGroup, today: string, retreats: Retreat[] = []) =>
  isCurrentOrFutureRetreat(resolveRetreat(group.retreatId, retreats), today);
