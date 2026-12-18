import { describe, expect, it } from "vitest";
import { addMonths, assessTrip, documentForTrip, monthsAndDaysBetween, overallReadiness, toDateOnly } from "./readiness";
import type { Passenger, TravelDocument, Trip } from "./types";

const passenger: Passenger = { id: "p1", fullName: "Abena Owusu-Ansah", accountType: "client", clientName: "Kente Capital Partners" };

const trip = (over: Partial<Trip> = {}): Trip => ({
  id: "t1",
  passengerId: "p1",
  route: "ACC → JNB",
  flight: "SA 53",
  departsAt: "2026-12-22T13:20:00+00:00",
  arrivesAt: "2026-12-22T21:05:00+00:00",
  domestic: false,
  status: "booked",
  nameMatch: "match",
  ...over,
});

const passport = (over: Partial<TravelDocument> = {}): TravelDocument => ({
  id: "d1",
  passengerId: "p1",
  type: "passport",
  expiresOn: "2030-01-01",
  verification: "verified",
  uploadedAt: "2026-01-01T09:00:00+00:00",
  ...over,
});

const results = (checks: { result: string }[]) => checks.map((c) => c.result);

describe("date arithmetic", () => {
  it("keeps month ends inside shorter months", () => {
    expect(addMonths(toDateOnly("2027-01-31"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(addMonths(toDateOnly("2028-01-31"), 1).toISOString().slice(0, 10)).toBe("2028-02-29");
  });

  it("counts whole months then days", () => {
    expect(monthsAndDaysBetween(toDateOnly("2026-12-22"), toDateOnly("2027-04-03"))).toEqual({ months: 3, days: 12 });
    expect(monthsAndDaysBetween(toDateOnly("2026-12-17"), toDateOnly("2027-06-30"))).toEqual({ months: 6, days: 13 });
  });

  it("rejects invalid dates instead of guessing", () => {
    expect(() => toDateOnly("not a date")).toThrow();
  });
});

describe("passport validity at departure (6 months required)", () => {
  it("fails below 6 months", () => {
    const checks = assessTrip(trip(), passenger, [passport({ expiresOn: "2027-04-03" })]);
    expect(checks[1]).toMatchObject({ result: "failed", note: "3 months 12 days left at departure. 6 months are required." });
  });

  it("needs review when met with less than a month to spare", () => {
    const checks = assessTrip(trip({ departsAt: "2026-12-17T09:55:00+00:00" }), passenger, [passport({ expiresOn: "2027-06-30" })]);
    expect(checks[1].result).toBe("review");
  });

  it("passes exactly at 7 months", () => {
    const checks = assessTrip(trip(), passenger, [passport({ expiresOn: "2027-07-22" })]);
    expect(checks[1].result).toBe("passed");
  });

  it("passes exactly at 6 months as a review, never a failure", () => {
    const checks = assessTrip(trip(), passenger, [passport({ expiresOn: "2027-06-22" })]);
    expect(checks[1].result).toBe("review");
  });

  it("says when the passport has already expired", () => {
    const checks = assessTrip(trip(), passenger, [passport({ expiresOn: "2026-12-01" })]);
    expect(checks[1]).toMatchObject({ result: "failed", note: "Expired before departure. 6 months are required." });
  });
});

describe("unverified documents are never treated as passing", () => {
  it("an uploaded but unverified passport leaves every check pending", () => {
    const checks = assessTrip(trip(), passenger, [passport({ verification: "unverified", expiresOn: undefined })]);
    expect(results(checks)).toEqual(["pending", "pending", "pending"]);
    expect(overallReadiness(checks).key).toBe("pending");
  });

  it("an unverified passport with a readable expiry still is not assessed", () => {
    const checks = assessTrip(trip(), passenger, [passport({ verification: "unverified" })]);
    expect(results(checks)).toEqual(["pending", "pending", "pending"]);
  });

  it("a rejected document fails", () => {
    const checks = assessTrip(trip(), passenger, [passport({ verification: "rejected" })]);
    expect(checks[0].result).toBe("failed");
    expect(overallReadiness(checks).key).toBe("not_ready");
  });

  it("no document on file is pending with a next step", () => {
    const checks = assessTrip(trip(), passenger, []);
    expect(checks[0]).toMatchObject({ result: "pending", todo: expect.stringContaining("Upload") });
  });

  it("a newer unverified upload does not replace the verified passport", () => {
    const old = passport({ id: "old", expiresOn: "2027-02-01" });
    const fresh = passport({ id: "new", verification: "unverified", uploadedAt: "2026-12-20T08:00:00+00:00" });
    expect(documentForTrip(trip(), [old, fresh])?.id).toBe("old");
  });
});

describe("domestic trips", () => {
  const domestic = trip({ domestic: true, route: "ACC → TML", arrivesAt: "2026-12-19T08:10:00+00:00" });
  const card = (expiresOn: string): TravelDocument => passport({ id: "gc", type: "ghana_card", expiresOn });

  it("prefers the Ghana Card and only needs it valid on the day", () => {
    const checks = assessTrip(domestic, passenger, [passport({ expiresOn: "2026-12-30" }), card("2026-12-19")]);
    expect(checks[0].name).toBe("Ghana Card verified");
    expect(checks[1].result).toBe("passed");
  });

  it("fails when the card expires before the day of travel", () => {
    const checks = assessTrip(domestic, passenger, [card("2026-12-18")]);
    expect(checks[1].result).toBe("failed");
  });
});

describe("name on ticket", () => {
  it("a mismatch needs review and shows both names", () => {
    const checks = assessTrip(trip({ nameMatch: "mismatch", ticketName: "ABENA OWUSU" }), passenger, [passport()]);
    expect(checks[2]).toMatchObject({ result: "review", note: "Ticket shows ABENA OWUSU. The document shows ABENA OWUSU-ANSAH." });
  });

  it("an unchecked name is pending", () => {
    const checks = assessTrip(trip({ nameMatch: "not_checked" }), passenger, [passport()]);
    expect(checks[2].result).toBe("pending");
  });
});

describe("overall readiness", () => {
  const r = (...xs: string[]) => overallReadiness(xs.map((result) => ({ result })));

  it("is travel ready only when every check passed", () => {
    expect(r("passed", "passed", "passed").label).toBe("Travel ready");
  });

  it("a failure outranks review and pending", () => {
    expect(r("passed", "failed", "review").label).toBe("Not travel ready");
    expect(r("pending", "failed").label).toBe("Not travel ready");
  });

  it("review outranks pending", () => {
    expect(r("pending", "review").label).toBe("Action required");
  });

  it("anything not explicitly passed is pending, including unknown results", () => {
    expect(r("passed", "pending").label).toBe("Pending assessment");
    expect(r("passed", "uploaded").label).toBe("Pending assessment");
    expect(r().label).toBe("Pending assessment");
  });

  it("counts in the summary", () => {
    expect(r("failed", "failed").summary).toBe("2 checks failed. The passenger cannot be cleared until they are resolved.");
    expect(r("review").summary).toBe("1 check needs attention before departure.");
  });
});
