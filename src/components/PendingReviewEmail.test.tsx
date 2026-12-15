import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PendingReviewEmail from "./PendingReviewEmail";
import { medicalReviewRequestsApi as api } from "../services/api";
jest.mock("../services/api", () => ({
  medicalReviewRequestsApi: {
    previewPendingEmail: jest.fn(),
    sendPendingEmail: jest.fn(),
  },
}));
const preview = api.previewPendingEmail as jest.Mock,
  send = api.sendPendingEmail as jest.Mock;
function compose() {
  render(<PendingReviewEmail />);
  fireEvent.click(screen.getByText("Email pending clients"));
  expect(screen.getByText("Preview email")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: "News" },
  });
  fireEvent.change(screen.getByLabelText("Message"), {
    target: { value: "Hello" },
  });
  expect(screen.getByRole("checkbox")).not.toBeChecked();
}
beforeEach(() => {
  jest.resetAllMocks();
  preview.mockResolvedValue({
    data: {
      id: "batch",
      versions: [
        {
          code: "pl",
          language: "Polish",
          subject: "Wiadomości",
          body: "Cześć",
        },
      ],
      recipients: ["1", "2"].map((clientId) => ({
        clientId,
        email: clientId + "@example.invalid",
        code: "pl",
        status: "ready",
      })),
      excluded: [],
      fallback: [],
      missing: 0,
      safety: false,
    },
  });
});
it("shows translations before confirmation and resumes without sending twice to completed recipients", async () => {
  compose();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Preview email"));
  expect(await screen.findByText("Cześć")).toBeVisible();
  expect(preview).toHaveBeenCalledWith({
    subject: "News",
    body: "Hello",
    translate: true,
  });
  expect(send).not.toHaveBeenCalled();
  send
    .mockResolvedValueOnce({ data: { status: "sent" } })
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce({ data: { status: "skipped" } });
  fireEvent.click(screen.getByText("Send to 2 clients"));
  fireEvent.click(await screen.findByText("Resume"));
  expect(await screen.findByText("1 sent · 1 skipped")).toBeVisible();
  expect(send.mock.calls).toEqual([
    ["batch", "1"],
    ["batch", "2"],
    ["batch", "2"],
  ]);
});
it("returns to the original draft and cancels without sending", async () => {
  compose();
  fireEvent.click(screen.getByText("Preview email"));
  fireEvent.click(await screen.findByText("Edit"));
  expect(screen.getByLabelText("Message")).toHaveValue("Hello");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(send).not.toHaveBeenCalled();
});
