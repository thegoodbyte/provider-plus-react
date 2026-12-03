import React, { lazy } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import MedicalReviewAdminWorkspace from "./MedicalReviewAdminWorkspace";
const MedicalReviewRequestsGrid = lazy(
  () => import("./MedicalReviewRequestsGrid"),
);
const MedicalReviewRequestsPage = lazy(
  () => import("./MedicalReviewRequestsPage"),
);
export default function MedicalReviewWorkspaceRoute({
  detail = false,
}: {
  detail?: boolean;
}) {
  const { user } = useAuth(),
    location = useLocation();
  const queue = new URLSearchParams(location.search).get("queue");
  if (!detail && user?.role === "admin" && ["grouped", "whatsapp"].includes(queue || "") &&
      new URLSearchParams(location.search).get("view") !== "tools" && new URLSearchParams(location.search).get("followUp") !== "1")
    return <MedicalReviewRequestsGrid workspaceView={queue as "grouped" | "whatsapp"} />;
  if (
    user?.role === "admin" &&
    new URLSearchParams(location.search).get("view") !== "tools" &&
    new URLSearchParams(location.search).get("followUp") !== "1"
  )
    return <MedicalReviewAdminWorkspace />;
  return detail ? <MedicalReviewRequestsPage /> : <MedicalReviewRequestsGrid />;
}
