import { describe, expect, it } from "vitest";
import { actionLabel, detailNote, outcomeOf, rangeStart, recordOf } from "./activity";

describe("activity log display", () => {
  it("names actions in plain words", () => {
    expect(actionLabel("trip.cancelled")).toBe("Trip cancelled");
    expect(actionLabel("something.new_thing")).toBe("Something new thing");
  });

  it("marks failed sign-ins as failed", () => {
    expect(outcomeOf("auth.code_rejected")).toBe("failed");
    expect(outcomeOf("document.verified")).toBe("success");
  });

  it("shows a reference, not a name", () => {
    expect(recordOf("trip", "1a2b3c4d-0000-4000-8000-000000000000")).toEqual({ type: "Trip", ref: "TRP-1A2B3C4D" });
    expect(recordOf(null, null)).toEqual({ type: "—", ref: "—" });
  });

  it("turns details into a short note", () => {
    expect(detailNote("staff.role_changed", { from: "staff", to: "it" })).toBe("Staff → IT");
    expect(detailNote("trip.cancelled", { reason: "visa_refused" })).toBe("Reason: visa refused");
    expect(detailNote("document.verified", { type: "passport", capture: "partial" })).toBe("Passport · partly read");
  });

  it("works out date ranges in Ghana time", () => {
    const now = new Date("2026-12-22T15:30:00Z");
    expect(rangeStart("today", now)?.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(rangeStart("7d", now)?.toISOString()).toBe("2026-12-16T00:00:00.000Z");
    expect(rangeStart("all", now)).toBeNull();
  });
});
