import { retreatYear } from "./retreatYearData";
const stay = (startDate: string, endDate: string) => ({
  name: "Retreat",
  location: "CZ",
  startDate,
  endDate,
});
test("overlapping and adjacent stays leave only full free days", () => {
  const data = retreatYear(2028, [
    stay("2027-12-27", "2028-01-02"),
    stay("2028-01-02", "2028-01-05"),
    stay("2028-01-06", "2028-01-07"),
    { ...stay("2028-01-08", "2028-01-08"), status: "cancelled" },
    stay("2028-01-09", "2029-01-02"),
    stay("2029-05-01", "2029-05-06"),
  ]);
  expect(data.count).toBe(4);
  expect(data.months[0].dates[1].retreats).toHaveLength(2);
  expect(data.gaps).toEqual([
    { start: new Date("2028-01-08"), end: new Date("2028-01-08"), length: 1 },
  ]);
});
test("disabled stays never block days, obscure enabled stays or trigger date warnings", () => {
  const disabled = { ...stay("2027-12-31", "2028-01-08"), disabled: true };
  const missing = { ...disabled, endDate: undefined };
  const empty = retreatYear(2028, [disabled, missing]);
  expect(empty.count).toBe(0);
  expect(empty.invalid).toEqual([]);
  expect(empty.gaps.map((gap) => gap.length)).toEqual([366]);

  const enabled = stay("2028-01-03", "2028-01-04");
  const mixed = retreatYear(2028, [disabled, enabled]);
  expect(mixed.count).toBe(1);
  expect(mixed.months[0].entries).toEqual([enabled]);
  expect(mixed.months[0].dates[2].retreats).toEqual([enabled]);
  expect(mixed.gaps.map((gap) => gap.length)).toEqual([2, 362]);
});

test("leap day and DST boundaries preserve calendar days", () => {
  const data = retreatYear(2028, [
    stay("2028-02-29T00:00:00.000Z", "2028-03-01"),
    stay("2028-04-01", "2028-04-01"),
  ]);
  expect(data.months[1].dates[28].retreats).toHaveLength(1);
  expect(data.gaps.map((g) => g.length)).toEqual([59, 30, 274]);
  expect(retreatYear(2027, []).gaps[0].length).toBe(365);
  expect(retreatYear(2028, [stay("2027-12-31", "2029-01-01")]).gaps).toEqual(
    [],
  );
});
test("unreliable dates cannot generate free days", () => {
  const data = retreatYear(2027, [
    stay("2027-02-29", "2027-03-04"),
    stay("2027-12-31", "2027-01-01"),
    stay("", "2027-06-03"),
  ]);
  expect(data.invalid).toHaveLength(3);
  expect(data.gaps).toEqual([]);
});

test("viewer offsets cannot move a retreat across years", () => {
  const data = retreatYear(2028, [
    stay("2028-01-01T01:00:00+05:00", "2028-01-01T23:00:00-08:00"),
  ]);
  expect(data.gaps[0].length).toBe(365);
  expect(data.months[0].dates[0].retreats).toHaveLength(1);
});
