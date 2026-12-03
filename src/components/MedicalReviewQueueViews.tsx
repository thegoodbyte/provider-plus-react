import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AppleButton from "./AppleButton";

export type MedicalReviewQueueView = "all" | "grouped" | "whatsapp";
export function medicalReviewQueueHref(search: string, view: MedicalReviewQueueView, createBucket = false) {
  const params = new URLSearchParams(search);
  params.delete("view");
  params.delete("review");
  params.delete("page");
  params.delete("createBucket");
  view === "all" ? params.delete("queue") : params.set("queue", view);
  if (createBucket) params.set("createBucket", "1");
  const query = params.toString();
  return "/admin/medical-review-requests" + (query ? "?" + query : "");
}
export default function MedicalReviewQueueViews({ active = "all" }: { active?: MedicalReviewQueueView }) {
  const location = useLocation(), navigate = useNavigate();
  return <div className="mr-queue-views" role="group" aria-label="Medical review views">
    {([["all", "All"], ["grouped", "Grouped"], ["whatsapp", "WhatsApp handled"]] as const).map(([view, label]) =>
      <AppleButton key={view} variant={active === view ? "primary" : "secondary"} aria-pressed={active === view}
        onClick={() => navigate(medicalReviewQueueHref(location.search, view))}>{label}</AppleButton>)}
  </div>;
}
