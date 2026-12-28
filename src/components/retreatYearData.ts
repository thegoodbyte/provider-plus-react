import type { Retreat } from "../types";
import { parseCalendarDate } from "../utils/dateFormat";

const DAY = 86400000;
// Use calendar components for display and UTC ordinals for arithmetic across DST.
function ordinal(value: Retreat["startDate"]) {
  // ISO timestamps carry a retreat date, independent of the viewer's offset.
  if (typeof value === "string" && Number.isNaN(Date.parse(value))) return NaN;
  const date = parseCalendarDate(
    typeof value === "string" ? value.slice(0, 10) : value,
  );
  if (!date) return NaN;
  const stamp = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  if (
    typeof value === "string" &&
    (!/^\d{4}-\d\d-\d\d(?:T|$)/.test(value) ||
      new Date(stamp).toISOString().slice(0, 10) !== value.slice(0, 10))
  )
    return NaN;
  return stamp / DAY;
}

export function retreatYear(year: number, retreats: Retreat[]) {
  const first = Date.UTC(year, 0, 1) / DAY;
  const after = Date.UTC(year + 1, 0, 1) / DAY;
  const days = Array.from({ length: after - first }, (_, index) => ({
    date: new Date((first + index) * DAY),
    retreats: [] as Retreat[],
  }));
  const invalid: Retreat[] = [];
  let count = 0;
  for (const retreat of retreats) {
    if (retreat.disabled || retreat.status === "cancelled") continue;
    const start = ordinal(retreat.startDate),
      end = ordinal(retreat.endDate);
    if (!(start <= end)) {
      invalid.push(retreat);
      continue;
    }
    if (end < first || start >= after) continue;
    count++;
    for (let i = Math.max(first, start); i <= Math.min(after - 1, end); i++)
      days[i - first].retreats.push(retreat);
  }
  const gaps: { start: Date; end: Date; length: number }[] = [];
  if (!invalid.length) {
    for (let i = 0; i < days.length; ) {
      if (days[i].retreats.length) {
        i++;
        continue;
      }
      const start = i;
      while (i < days.length && !days[i].retreats.length) i++;
      gaps.push({
        start: days[start].date,
        end: days[i - 1].date,
        length: i - start,
      });
    }
  }
  const months = Array.from({ length: 12 }, (_, index) => {
    const dates = days.filter((day) => day.date.getUTCMonth() === index);
    return {
      dates,
      entries: Array.from(new Set(dates.flatMap((day) => day.retreats))),
    };
  });
  return { months, count, gaps, invalid };
}
