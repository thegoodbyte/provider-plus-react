import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import MedicalReviewFutureFilter, { useMedicalReviewToday } from "./MedicalReviewFutureFilter";

it("stores the option in the URL while preserving filters and resetting pagination", () => {
  const Location = () => <output>{useLocation().search}</output>;
  render(<MemoryRouter initialEntries={["/admin/medical-review-requests?q=Jan&queue=grouped&page=3"]}><MedicalReviewFutureFilter /><Location /></MemoryRouter>);
  const checkbox = screen.getByRole("checkbox", { name: "Future retreats only" });
  expect(checkbox).not.toBeChecked();
  fireEvent.click(checkbox);
  expect(screen.getByRole("status")).toHaveTextContent("q=Jan&queue=grouped&futureOnly=1");
  expect(screen.getByRole("status")).not.toHaveTextContent("page=");
  expect(checkbox).toBeChecked();
  fireEvent.click(checkbox);
  expect(screen.getByRole("status")).not.toHaveTextContent("futureOnly");
});
it("updates the calendar when a tab resumes after Prague midnight and cleans its timer", () => {
  jest.useFakeTimers();
  try {
    jest.setSystemTime(new Date("2026-12-02T22:59:00Z"));
    const Today = () => <output>{useMedicalReviewToday()}</output>;
    const { unmount } = render(<Today />);
    expect(screen.getByRole("status")).toHaveTextContent("2026-12-02");
    act(() => { jest.setSystemTime(new Date("2026-12-02T23:01:00Z")); window.dispatchEvent(new Event("focus")); });
    expect(screen.getByRole("status")).toHaveTextContent("2026-12-03");
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  } finally { jest.useRealTimers(); }
});
