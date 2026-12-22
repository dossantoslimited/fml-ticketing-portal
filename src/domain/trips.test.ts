import { describe, expect, it } from "vitest";
import { flightOf, isDomestic, routeOf, segmentProblems, tidyFlight, type Segment } from "./trips";

const leg = (over: Partial<Segment> = {}): Segment => ({ flight: "KQ 511", from: "ACC", to: "LOS", departs: "2026-12-25T06:30", arrives: "2026-12-25T08:05", ...over });

describe("trip segments", () => {
  it("builds the route and flight text from the legs", () => {
    const legs = [leg(), leg({ flight: "KQ 533", from: "LOS", to: "NBO", departs: "2026-12-25T10:40", arrives: "2026-12-25T17:50" })];
    expect(routeOf(legs)).toBe("ACC → LOS → NBO");
    expect(flightOf(legs)).toBe("KQ 511, KQ 533");
    expect(segmentProblems(legs)).toEqual({});
  });

  it("shows both airports when a connection changes airport", () => {
    expect(routeOf([leg({ to: "LHR" }), leg({ from: "LGW", to: "JFK", departs: "2026-12-26T09:00", arrives: "2026-12-26T12:00" })])).toBe("ACC → LHR → LGW → JFK");
  });

  it("marks a trip inside Ghana as domestic", () => {
    expect(isDomestic([leg({ to: "TML" })])).toBe(true);
    expect(isDomestic([leg()])).toBe(false);
  });

  it("tidies flight numbers", () => {
    expect(tidyFlight(" kq512 ")).toBe("KQ 512");
    expect(tidyFlight("ba 78")).toBe("BA 78");
  });

  it("explains each problem on its own field", () => {
    const problems = segmentProblems([leg({ flight: "KQ", to: "ACC", arrives: "" })]);
    expect(Object.keys(problems).sort()).toEqual(["0.arrives", "0.flight", "0.to"]);
    expect(segmentProblems([])).toHaveProperty("segments");
  });

  it("allows a westbound flight that lands 'earlier' on the local clock, but not a day earlier", () => {
    expect(segmentProblems([leg({ from: "LOS", to: "ACC", departs: "2026-12-25T10:00", arrives: "2026-12-25T09:55" })])).toEqual({});
    expect(segmentProblems([leg({ arrives: "2026-12-24T06:00" })])).toHaveProperty("0.arrives");
  });

  it("refuses legs out of order", () => {
    expect(segmentProblems([leg(), leg({ from: "LOS", to: "NBO", departs: "2026-12-24T10:00", arrives: "2026-12-24T17:00" })])).toHaveProperty("1.departs");
  });
});

describe("older trips without stored flights", () => {
  it("rebuilds one flight from the route and times", async () => {
    const { fallbackSegments } = await import("./trips");
    expect(fallbackSegments({ route: "ACC → LOS → NBO", flight: "2 segments", departsAt: "2026-12-25T06:30:00+00:00", arrivesAt: "2026-12-25T17:50:00+00:00" })).toEqual([
      { flight: "", from: "ACC", to: "NBO", departs: "2026-12-25T06:30", arrives: "2026-12-25T17:50" },
    ]);
  });
});
