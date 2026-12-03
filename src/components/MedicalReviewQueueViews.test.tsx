import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import MedicalReviewQueueViews, { medicalReviewQueueHref } from "./MedicalReviewQueueViews";
it("keeps grouping separate from method and retains workspace filters", () => {
  expect(medicalReviewQueueHref("?q=Jan&method=review_link&retreat=r&review=old&page=2", "grouped", true))
    .toBe("/admin/medical-review-requests?q=Jan&method=review_link&retreat=r&queue=grouped&createBucket=1");
  expect(medicalReviewQueueHref("?queue=whatsapp&createBucket=1&type=ekg", "all"))
    .toBe("/admin/medical-review-requests?type=ekg");
});
it("exposes all three views with an explicit selected state and real navigable URL", () => {
  const Location = () => <output>{useLocation().search}</output>;
  render(<MemoryRouter initialEntries={["/admin/medical-review-requests?q=Jan"]}><MedicalReviewQueueViews /><Location /></MemoryRouter>);
  expect(screen.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Grouped", exact: true }));
  expect(screen.getByRole("status")).toHaveTextContent("q=Jan&queue=grouped");
  fireEvent.click(screen.getByRole("button", { name: "WhatsApp handled", exact: true }));
  expect(screen.getByRole("status")).toHaveTextContent("queue=whatsapp");
});
