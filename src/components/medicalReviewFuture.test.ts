import { medicalReviewToday, retreatEndDay, isCurrentOrFutureRetreat, isFutureMedicalReview, isFutureMedicalReviewGroup } from "./medicalReviewFuture";

it("filters by retreat end day, retaining today and ongoing retreats", () => {
  const today = "2026-12-03";
  expect(isCurrentOrFutureRetreat({ startDate: "2026-11-29", endDate: "2026-12-02" }, today)).toBe(false);
  expect(isCurrentOrFutureRetreat({ startDate: "2026-11-29", endDate: "2026-12-03T00:00:00.000Z" }, today)).toBe(true);
  expect(isCurrentOrFutureRetreat({ endDate: "2026-12-04" }, today)).toBe(true);
  expect(isFutureMedicalReview({ createdAt: "2099-01-01", retreatId: { endDate: "2026-12-02" } } as any, today)).toBe(false);
  expect(isFutureMedicalReview({ createdAt: "2020-01-01", retreatId: { endDate: "2027-01-01" } } as any, today)).toBe(true);
});
it("does not silently hide missing, deleted or invalid retreat dates", () => {
  for (const retreat of [null, "unpopulated-id", {}, { endDate: null }, { endDate: "invalid" }, { endDate: "2026-02-30" }])
    expect(isCurrentOrFutureRetreat(retreat, "2026-12-03")).toBe(true);
  expect(retreatEndDay("2026-02-30")).toBeNull();
  expect(retreatEndDay(new Date("invalid"))).toBeNull();
});
it("handles leap/month boundaries and uses the Prague calendar across DST and midnight", () => {
  expect(retreatEndDay("2028-02-29")).toBe("2028-02-29");
  expect(retreatEndDay("2027-02-29")).toBeNull();
  expect(isCurrentOrFutureRetreat({ endDate: "2028-02-29" }, "2028-03-01")).toBe(false);
  expect(medicalReviewToday(new Date("2026-12-02T23:30:00Z"))).toBe("2026-12-03");
  expect(medicalReviewToday(new Date("2026-03-28T23:30:00Z"))).toBe("2026-03-29");
  expect(medicalReviewToday(new Date("2026-10-24T22:30:00Z"))).toBe("2026-10-25");
});
it("resolves legacy retreat IDs for requests/groups and responds to rescheduling without modifying data", () => {
  const retreats: any = [{ _id: "r", endDate: "2026-12-02" }], request: any = { retreatId: "r" };
  expect(isFutureMedicalReview(request, "2026-12-03", retreats)).toBe(false);
  expect(isFutureMedicalReviewGroup({ retreatId: "r" } as any, "2026-12-03", retreats)).toBe(false);
  retreats[0].endDate = "2027-01-01";
  expect(isFutureMedicalReview(request, "2026-12-03", retreats)).toBe(true);
  expect(request).toEqual({ retreatId: "r" });
  expect(isFutureMedicalReviewGroup({ groupType: "custom", endDate: "2020-01-01" } as any, "2026-12-03")).toBe(true);
});
