import React, { useState } from "react";
import { Dropdown } from "antd";
import { MoreHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { MedicalReviewRequest } from "../types";
import { User } from "../services/usersApi";
import { medicalReviewRequestsApi } from "../services/api";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import AppleButton from "./AppleButton";
import MedicalAdvisorHandoffDialog from "./MedicalAdvisorHandoffDialog";
/** The compact queue retains operational actions without a row of competing buttons. */
export default function MedicalReviewWorkspaceActions({
  request,
  advisors,
  onSaved,
  onOpen,
}: {
  request: MedicalReviewRequest;
  advisors: User[];
  onSaved: (r: MedicalReviewRequest) => void;
  onOpen: () => void;
}) {
  const navigate = useNavigate(),
    [dialog, setDialog] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const action = async (key: string) => {
    if (key === "review") {
      onOpen();
      return;
    }
    if (key === "handoff") {
      setDialog(true);
      return;
    }
    if (key === "edit") {
      navigate(`/admin/medical-review-requests/${request._id}/edit`);
      return;
    }
    if (key === "tools") {
      navigate(`/admin/medical-review-requests/${request._id}?view=tools`);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (key === "follow") {
        const r = await medicalReviewRequestsApi.setFollowUp(
          request._id!,
          !request.followUpRequired,
        );
        onSaved({ ...request, ...r.data });
        try {
          onSaved(
            (
              await medicalReviewRequestsApi.getOne(request._id!, {
                suppressGlobalError: true,
              })
            ).data,
          );
          setNotice("Follow-up updated.");
        } catch {
          setNotice(
            "Follow-up updated. Refresh the review before editing its decision.",
          );
        }
      }
      if (key === "notify") {
        const r = await medicalReviewRequestsApi.notifySubmission(request._id!);
        setNotice(
          r.data.emailSent
            ? "Client submission notification sent."
            : "No email was sent. Check client message history.",
        );
      }
    } catch (e) {
      setError(
        apiErrorMessage(e, "Could not complete this action. Please retry."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mr-row-actions">
      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            { key: "review", label: "Open review" },
            { key: "handoff", label: "Send to medical advisor" },
            {
              key: "follow",
              label: request.followUpRequired
                ? "Clear follow-up"
                : "Flag for follow-up",
            },
            { key: "notify", label: "Notify client of submission" },
            { key: "edit", label: "Edit review and assignment" },
            { key: "tools", label: "More review tools" },
          ],
          onClick: ({ key }) => void action(key),
        }}
      >
        <AppleButton
          variant="ghost"
          disabled={busy}
          aria-label={`Actions for MRR ${request.display_id}`}
        >
          <MoreHorizontal size={19} aria-hidden="true" />
        </AppleButton>
      </Dropdown>
      {error && <p role="alert">{error}</p>}
      {notice && <small role="status">{notice}</small>}
      {dialog && (
        <MedicalAdvisorHandoffDialog
          requestId={request._id!}
          role="admin"
          advisors={advisors}
          onSaved={onSaved}
          onClose={() => setDialog(false)}
        />
      )}
    </div>
  );
}
