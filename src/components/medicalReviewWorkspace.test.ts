import {
  detailedStatus,
  methodOf,
  outcomeOf,
  matchesWorkspaceSearch,
  workspaceCounts,
  isNotSentYet,
  matchesReviewType,
  assigneeInitials,
  compactSentTime,
} from "./medicalReviewWorkspace";
const row = (values: any = {}) =>
  ({
    _id: "r",
    status: "not_sent",
    reviewChannel: "internal",
    clientId: {
      _id: "c",
      display_id: 1349,
      firstName: "Jan",
      lastName: "Taborski",
    },
    display_id: 1566,
    ...values,
  }) as any;
it("keeps populated and legacy advisor identities compact without calling assigned users unassigned", () => {
  expect(assigneeInitials(row({ assignedToUserId: { firstName: "Saeeda", lastName: "Lakhani" } }))).toBe("SL");
  expect(assigneeInitials(row({ assignedToUserId: { firstName: "Martin", lastName: "Halla" } }))).toBe("MH");
  expect(assigneeInitials(row({ assignedTo: "  Anna Maria Nováková  " }))).toBe("AN");
  expect(assigneeInitials(row({ assignedToUserId: { email: "martin.halla@example.invalid" } }))).toBe("MH");
  expect(assigneeInitials(row())).toBe("");
});
it("formats sent timestamps in fixed month.day.year order with local 24-hour time", () => {
  const date = new Date(2026, 11, 2, 9, 3);
  expect(compactSentTime(date)).toEqual({ date: "12.02.26", time: "09:03", iso: date.toISOString() });
  expect(compactSentTime(new Date(2028, 1, 29, 23, 59))?.date).toBe("02.29.28");
  expect(compactSentTime("invalid")).toBeNull();
  expect(compactSentTime()).toBeNull();
});
it("does not invent a route from internal default, assignment or a generated token", () => {
  expect(methodOf(row())).toBe("not_routed");
  expect(
    methodOf(row({ assignedTo: "Advisor", accessTokenHash: "hash" })),
  ).toBe("not_routed");
  expect(
    methodOf(
      row({ advisorResponseMethod: "review_link", reviewChannel: "whatsapp" }),
    ),
  ).toBe("review_link");
  expect(
    methodOf(row({ reviewMethod: "direct", reviewChannel: "whatsapp" })),
  ).toBe("direct");
});
it("pending advisor answer is distinct from final clearance, caution and more-info outcomes", () => {
  const pending = row({ status: "pending", advisorAnswer: { decision: "OK" } });
  expect(outcomeOf(pending)).toBe("pending");
  expect(detailedStatus(pending)).toBe("Advisor replied · confirm");
  expect(outcomeOf(row({ status: "caution" }))).toBe("approved");
  expect(outcomeOf(row({ status: "needs_resubmission" }))).toBe("info");
  expect(outcomeOf(row({ status: "wont_do" }))).toBe("declined");
  expect(outcomeOf(row({ status: "cancelled" }))).toBe("other");
});
it("counts only advisor replies still awaiting confirmation", () => {
  const reply = { advisorAnswer: { decision: "OK" } };
  const rows = [
    row({ status: "pending", ...reply }),
    row({ status: "pending" }),
    row({ status: "approved", ...reply }),
    row({ status: "pending", reviewDecision: "approved", ...reply }),
    row({ status: "pending", reviewMethod: "direct", ...reply }),
  ];
  expect(workspaceCounts(rows).outcomes).toMatchObject({ advisor_replied: 1, pending: 4 });
  expect(rows.filter(r => detailedStatus(r) === "Advisor replied · confirm")).toEqual([rows[0]]);
});
it("method counts partition all sibling records before pagination and combined filtering can distinguish WhatsApp from links", () => {
  const rows = Array.from({ length: 60 }, (_, i) =>
    row({
      reviewMethod: i % 2 ? "whatsapp" : "review_link",
      status: i < 40 ? "sent" : "approved",
    }),
  );
  const c = workspaceCounts(rows);
  expect(c.methods).toMatchObject({
    all: 60,
    whatsapp: 30,
    review_link: 30,
    not_routed: 0,
  });
  expect(c.outcomes).toMatchObject({ pending: 40, approved: 20 });
  expect(
    rows.filter(
      (r) => methodOf(r) === "review_link" && outcomeOf(r) === "approved",
    ),
  ).toHaveLength(10);
});
it("search matches actual client ID and authoritative booking number without treating private clinical notes as search labels", () => {
  const r = row({
    bookingContext: { id: "b", number: 1354 },
    medicalStaffNotes: "private note",
  });
  for (const q of ["Jan Taborski", "#1349", "1566", "1354"])
    expect(matchesWorkspaceSearch(r, q)).toBe(true);
  expect(matchesWorkspaceSearch(r, "private note")).toBe(false);
});


it("filters by recorded test type, including combined and populated artifact records", () => {
  expect(matchesReviewType(row({ requestType: "both" }), "ekg")).toBe(true);
  expect(matchesReviewType(row({ requestType: "both" }), "liver")).toBe(true);
  expect(matchesReviewType(row({ artifactIds: [{ artifactType: "medications_form" }] }), "medication")).toBe(true);
  expect(matchesReviewType(row({ documentType: "psych screening" }), "psych")).toBe(true);
  expect(matchesReviewType(row({ requestType: "blood_pressure_review" }), "blood")).toBe(false);
  expect(matchesReviewType(row({ requestType: "general_clearance" }), "all")).toBe(true);
});


it("counts unsent reviews within pending and respects delivery, replies and reassignment", () => {
  const cases = [
    row(),
    row({ status: "pending" }),
    row({ advisorDeliveryStatus: "unsent", sentForReviewAt: "historical" }),
    row({ advisorDeliveryStatus: "sent" }),
    row({ status: "pending", sentForReviewAt: "legacy" }),
    row({ whatsappStatus: "awaiting_response" }),
    row({ whatsappSentAt: "sent" }),
    row({ advisorAnswer: {} }),
    row({ reviewDecision: "OK" }),
    row({ reviewMethod: "direct" }),
    row({ status: "approved" }),
  ];
  expect(cases.map(isNotSentYet)).toEqual([true, true, true, false, false, false, false, false, false, false, false]);
  expect(workspaceCounts(cases).outcomes).toMatchObject({ all: 11, pending: 10, not_sent: 3, approved: 1 });
});
