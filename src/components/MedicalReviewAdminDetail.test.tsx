import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MedicalReviewAdminDetail from "./MedicalReviewAdminDetail";
import { medicalReviewRequestsApi } from "../services/api";
jest.mock("../services/api", () => ({
  medicalReviewRequestsApi: { setReviewMethod: jest.fn(), review: jest.fn(), getContext: jest.fn().mockResolvedValue({ data: { client: { language: "en" } } }) },
}));
jest.mock("./MedicalReviewDocumentViewer", () => () => (
  <div>Real document viewer boundary</div>
));
jest.mock("./MedicalAdvisorHandoff", () => () => <div>Advisor handoff</div>);
jest.mock("./MedicalReviewClientMessages", () => () => null);
jest.mock("./MedicalReviewFollowUpButton", () => () => null);
jest.mock("./MrrWhatsappDownloadButton", () => () => null);
jest.mock("./MedicalReviewBookingLink", () => () => null);
beforeEach(() => { (medicalReviewRequestsApi.getContext as jest.Mock).mockResolvedValue({ data: { client: { language: "en" } } }); });
const base: any = {
  _id: "r",
  display_id: 1566,
  status: "pending",
  reviewMethod: "review_link",
  updatedAt: "2026-11-30T12:00:00Z",
  clientId: {
    _id: "c",
    firstName: "Jan",
    lastName: "Taborski",
    display_id: 1349,
  },
  advisorAnswer: {
    decision: "caution",
    notes: "Advisor notes",
    answeredBy: "Advisor",
    answeredAt: "2026-11-30T10:00:00Z",
  },
};
const mount = (r = base, onSaved = jest.fn(), role = "admin") =>
  render(
    <MemoryRouter>
      <MedicalReviewAdminDetail
        request={r}
        advisors={[]}
        role={role}
        onSaved={onSaved}
        onRefresh={jest.fn()}
        backHref="/admin/medical-review-requests?q=Jan"
      />
    </MemoryRouter>,
  );
it("shows provisional answer and requires explicit choice/save with a current record version", async () => {
  (medicalReviewRequestsApi.review as jest.Mock).mockResolvedValue({
    data: { ...base, status: "caution", reviewDecision: "caution" },
  });
  const saved = jest.fn();
  mount(base, saved);
  expect(screen.getByText("Advisor replied · confirm")).toBeVisible();
  expect(screen.getByRole("button", { name: "Save decision" })).toBeDisabled();
  expect(medicalReviewRequestsApi.review).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Use advisor answer" }));
  expect(
    screen.getByRole("textbox", { name: "Review notes · private" }),
  ).toHaveValue("Advisor notes");
  fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
  await waitFor(() =>
    expect(medicalReviewRequestsApi.review).toHaveBeenCalledWith(
      "r",
      expect.objectContaining({
        reviewDecision: "caution",
        medicalStaffNotes: "Advisor notes",
        expectedUpdatedAt: base.updatedAt,
      }),
    ),
  );
  expect(saved).toHaveBeenCalled();
});
it("does not save a changed routing selection or a clinical decision until explicitly requested", async () => {
  (medicalReviewRequestsApi.setReviewMethod as jest.Mock).mockResolvedValue({
    data: { ...base, reviewMethod: "direct" },
  });
  mount();
  fireEvent.click(screen.getByRole("button", { name: /C Direct/ }));
  expect(screen.getByRole("button", { name: "Save decision" })).toBeDisabled();
  expect(medicalReviewRequestsApi.setReviewMethod).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save review method" }));
  await waitFor(() =>
    expect(medicalReviewRequestsApi.setReviewMethod).toHaveBeenCalledWith(
      "r",
      "direct",
      base.updatedAt,
    ),
  );
});

it("does not expose client message writes to medical staff", () => { mount(base, jest.fn(), "medical_staff"); expect(screen.queryByRole("region", { name: "Message to client" })).not.toBeInTheDocument(); });

it("links each unique source artifact and resolves populated and legacy references", () => {
  mount({ ...base, medicalArtifactId: "source-a", artifactIds: [
    { _id: "source-a", title: "Liver panel" }, "source-b",
  ] }, jest.fn(), "medical_staff");
  expect(screen.getByRole("link", { name: "Original artifact 1 · Liver panel" })).toHaveAttribute("href", "/admin/medical-artifacts/source-a");
  expect(screen.getByRole("link", { name: "Original artifact 2" })).toHaveAttribute("href", "/admin/medical-artifacts/source-b");
  expect(screen.getAllByRole("link", { name: /Original artifact/ })).toHaveLength(2);
});

it("shows missing-source information to staff and keeps artifact navigation out of advisor detail", () => {
  const view = mount();
  expect(screen.getByText("No original artifact linked.")).toBeVisible();
  view.unmount();
  mount({ ...base, artifactIds: ["source-a"] }, jest.fn(), "medical_advisor");
  expect(screen.queryByRole("link", { name: /Original artifact/ })).not.toBeInTheDocument();
});

it("distinguishes the corrected document from the original review", () => {
  mount({ ...base, requestType: "ekg_review", artifactIds: [
    { _id: "source", artifactType: "ekg", documentType: "Liver" },
  ] });
  expect(screen.getByText("Current document: Liver Panel. Original review: EKG.")).toBeVisible();
});
