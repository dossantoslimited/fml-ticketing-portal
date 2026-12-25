import { describe, expect, it } from "vitest";
import { categoryOf, whereabouts, type FlightFact } from "./personnel";

const today = new Date("2026-12-25T00:00:00Z");
const trip = (route: string, departs: string, arrives = departs, status: FlightFact["status"] = "booked"): FlightFact => ({ route, departsAt: `${departs}T10:00:00+00:00`, arrivesAt: `${arrives}T18:00:00+00:00`, status });

describe("categories", () => {
  it("treats private customers as walk-ins", () => {
    expect(categoryOf({ accountType: "customer" })).toBe("walk_in");
    expect(categoryOf({ accountType: "client", category: "expatriate" })).toBe("expatriate");
    expect(categoryOf({ accountType: "client" })).toBeUndefined();
  });
});

describe("Personnel status", () => {
  it("is In-transit from the departure day to the arrival day", () => {
    expect(whereabouts("expatriate", [trip("CDG → ACC", "2026-12-25")], today).status).toBe("in_transit");
    expect(whereabouts("local", [trip("ACC → DXB → AKL", "2026-12-24", "2026-12-26")], today).status).toBe("in_transit");
  });

  it("uses where the last trip ended, not the first flight of it", () => {
    expect(whereabouts("expatriate", [trip("CDG → ACC", "2026-12-01"), trip("ACC → CDG", "2026-12-20")], today).status).toBe("home_country");
    expect(whereabouts("expatriate", [trip("LHR → CDG → ACC", "2026-12-01")], today).status).toBe("in_country");
  });

  it("names the work site, the rest of Ghana, and abroad for locals", () => {
    expect(whereabouts("local", [trip("ACC → TKD", "2026-12-20")], today).status).toBe("on_site");
    expect(whereabouts("local", [trip("TKD → ACC", "2026-12-20")], today).status).toBe("off_site");
    expect(whereabouts("local", [trip("ACC → JNB", "2026-12-20")], today).status).toBe("outside_country");
    expect(whereabouts("walk_in", [trip("ACC → JNB", "2026-12-20")], today).status).toBe("outside_country");
  });

  it("with no past trip, uses where the next one starts", () => {
    const w = whereabouts("expatriate", [trip("ACC → CDG", "2026-12-30")], today);
    expect(w.status).toBe("in_country");
    expect(w.basis?.kind).toBe("next");
  });

  it("ignores cancelled trips", () => {
    expect(whereabouts("expatriate", [trip("CDG → ACC", "2026-12-01"), trip("ACC → CDG", "2026-12-20", "2026-12-20", "cancelled")], today).status).toBe("in_country");
  });

  it("never guesses: no trips means Not known", () => {
    expect(whereabouts("expatriate", [], today)).toEqual({ status: "unknown" });
  });
});
