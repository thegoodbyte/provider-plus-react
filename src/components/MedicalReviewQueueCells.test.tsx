import React from "react";
import { render, screen } from "@testing-library/react";
import { ReviewAssignee, ReviewDocumentIcons, ReviewSentTime } from "./MedicalReviewQueueCells";
const row = (values: any = {}) => ({ _id: "r", ...values }) as any;
it("retains full accessible and hover identity while only showing initials", () => {
  render(<ReviewAssignee request={row({ assignedToUserId: { firstName: "Saeeda", lastName: "Lakhani" } })} />);
  expect(screen.getByRole("img", { name: "Saeeda Lakhani" })).toHaveTextContent("SL");
  expect(screen.getByTitle("Saeeda Lakhani")).toBeInTheDocument();
});
it("distinguishes unassigned, combined tests and unknown documents", () => {
  const { rerender } = render(<ReviewAssignee request={row()} />);
  expect(screen.getByRole("img", { name: "Unassigned" })).not.toHaveTextContent("Unassigned");
  rerender(<ReviewDocumentIcons request={row({ requestType: "both" })} />);
  expect(screen.getByRole("img", { name: "EKG" })).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Liver panel" })).toBeInTheDocument();
  rerender(<ReviewDocumentIcons request={row({ artifactIds: [{ documentType: "medications_form" }] })} />);
  expect(screen.getByRole("img", { name: "Medications" })).toBeInTheDocument();
  rerender(<ReviewDocumentIcons request={row()} />);
  expect(screen.getByRole("img", { name: "Other" })).toBeInTheDocument();
});
it("does not imply a missing sent date and retains a machine-readable timestamp", () => {
  const { rerender, container } = render(<ReviewSentTime />);
  expect(container).toHaveTextContent("—");
  const value = new Date(2026, 11, 2, 21, 23);
  rerender(<ReviewSentTime value={value} />);
  expect(screen.getByText("12.02.26")).toBeInTheDocument();
  expect(screen.getByText("21:23")).toBeInTheDocument();
  expect(container.querySelector("time")).toHaveAttribute("datetime", value.toISOString());
});
