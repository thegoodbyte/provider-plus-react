import React from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Retreat } from "../types";
import AppleButton from "./AppleButton";
import { retreatYear } from "./retreatYearData";
import { formatRetreatCalendarDate } from "./RetreatsGrid.helpers";
import "./RetreatYear.css";

const short = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "UTC",
});
const label = (r: Retreat) => r.code || r.retreatCode || r.name;
const stayDate = (date: Retreat["startDate"]) =>
  formatRetreatCalendarDate(
    typeof date === "string" ? date.slice(0, 10) : date,
    { month: "short", day: "numeric" },
  );
const dayCount = (n: number) => (n === 1 ? "1 day" : n + " days");
type Props = {
  year: number;
  onYear: (year: number) => void;
  retreats: Retreat[];
  routePrefix: string;
};

export default function RetreatYear({
  year,
  onYear,
  retreats,
  routePrefix,
}: Props) {
  const { months, count, gaps, invalid } = retreatYear(year, retreats);
  const now = new Date();
  const href = (r: Retreat) => "/" + routePrefix + "/retreats/" + r._id;
  const longest = Math.max(0, ...gaps.map((g) => g.length));
  const link = (r: Retreat) =>
    r._id ? (
      <Link to={href(r)} title={r.name}>
        {label(r)}
      </Link>
    ) : (
      label(r)
    );
  return (
    <section className="retreat-year" aria-label="Year calendar">
      <div className="ry-header">
        <div className="ry-controls">
          <AppleButton
            variant="secondary"
            size="sm"
            aria-label="Previous year"
            disabled={year <= 1000}
            onClick={() => onYear(year - 1)}
          >
            <ChevronLeft size={16} />
          </AppleButton>
          <h2 aria-live="polite">{year}</h2>
          <AppleButton
            variant="secondary"
            size="sm"
            aria-label="Next year"
            disabled={year >= 9999}
            onClick={() => onYear(year + 1)}
          >
            <ChevronRight size={16} />
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => onYear(now.getFullYear())}
          >
            This year
          </AppleButton>
        </div>
        <div className="ry-key">
          <span>
            {count} {count === 1 ? "retreat" : "retreats"}
          </span>
          {!invalid.length && (
            <span>
              {dayCount(gaps.reduce((sum, g) => sum + g.length, 0))} free
            </span>
          )}
        </div>
      </div>
      <p className="ry-note">
        Arrival and departure days count as busy. Includes disabled retreats,
        excludes cancellations and ignores list filters.
      </p>
      {invalid.length > 0 && (
        <div role="alert" className="ry-warning">
          Free days are hidden until these retreat dates are corrected:{" "}
          {invalid.map((r, i) => (
            <React.Fragment key={i}>
              {i > 0 ? ", " : ""}
              {link(r)}
            </React.Fragment>
          ))}
        </div>
      )}
      <div className="ry-layout">
        {!invalid.length && (
          <aside aria-label="Free time">
            <h3>Free time</h3>
            {!count && <p>No retreats scheduled in {year}.</p>}
            {!gaps.length && <p>No full days free this year.</p>}
            <ul>
              {gaps.map((g) => (
                <li key={g.start.getTime()}>
                  <span>
                    {short.format(g.start)}
                    {g.length > 1 && " – " + short.format(g.end)}
                  </span>
                  <strong>{dayCount(g.length)}</strong>
                </li>
              ))}
            </ul>
            {gaps.length > 1 && <p>Longest break: {dayCount(longest)}</p>}
          </aside>
        )}
        <div className="ry-months">
          {months.map(({ dates, entries }, i) => (
            <section key={i} className="ry-month">
              <h3>{monthName.format(dates[0].date)}</h3>
              <div className="ry-days">
                {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => (
                  <small key={w}>{w}</small>
                ))}
                {dates.map(({ date, retreats: busy }, index) => {
                  const day = date.getUTCDate();
                  const style =
                    index === 0
                      ? { gridColumnStart: 1 + ((date.getUTCDay() + 6) % 7) }
                      : undefined;
                  const today =
                    year === now.getFullYear() &&
                    i === now.getMonth() &&
                    day === now.getDate();
                  const title =
                    short.format(date) +
                    " · " +
                    (busy.length
                      ? busy.map(label).join(", ")
                      : invalid.length
                        ? "Unknown"
                        : "Free");
                  const props = {
                    style,
                    title,
                    "aria-label": title,
                    "aria-current": today ? ("date" as const) : undefined,
                    className: busy.length
                      ? "ry-busy"
                      : invalid.length
                        ? ""
                        : "ry-free",
                  };
                  return busy.length === 1 && busy[0]._id ? (
                    <Link key={day} {...props} to={href(busy[0])}>
                      {day}
                    </Link>
                  ) : (
                    <span key={day} {...props}>
                      {day}
                    </span>
                  );
                })}
              </div>
              {entries.map((r, j) => (
                <div className="ry-entry" key={r._id || j}>
                  {link(r)}{" "}
                  <span>
                    {stayDate(r.startDate)} – {stayDate(r.endDate)}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
