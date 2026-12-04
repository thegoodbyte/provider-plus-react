import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { medicalReviewToday } from "./medicalReviewFuture";
import "./MedicalReviewFutureFilter.css";

export function useMedicalReviewToday() {
  const [today, setToday] = useState(() => medicalReviewToday());
  useEffect(() => {
    const refresh = () => setToday(medicalReviewToday());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  return today;
}
export default function MedicalReviewFutureFilter() {
  const location = useLocation(), navigate = useNavigate();
  const fromUrl = new URLSearchParams(location.search).get("futureOnly") === "1";
  const [checked, setChecked] = useState(fromUrl);
  useEffect(() => setChecked(fromUrl), [fromUrl]);
  return <div className="mr-future-filter">
    <label title="Uses the retreat end calendar day. Today, ongoing retreats and reviews without dates remain visible.">
      <input type="checkbox" checked={checked} onChange={event => {
        const next = event.target.checked;
        setChecked(next);
        const params = new URLSearchParams(location.search);
        next ? params.set("futureOnly", "1") : params.delete("futureOnly");
        params.delete("page");
        navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
      }} />
      Future retreats only
    </label>
    <small>Includes today and ongoing retreats. Reviews without retreat dates stay visible.</small>
  </div>;
}
