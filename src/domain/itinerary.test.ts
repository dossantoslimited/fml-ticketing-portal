import { describe, expect, it } from "vitest";
import { isSimilarName, nameFromBooking, nameKey, readItinerary, splitIntoTrips } from "./itinerary";

// A made-up booking in the booking system's layout: Accra to Lagos via Abidjan and back.
const flight = (o: { dep: string; arr?: string; no: string; from: string; fromCity: string; to: string; toCity: string; t1: string; t2: string; seat?: string }) => [
  "DEPARTURE:", o.dep, ...(o.arr ? ["ARRIVAL:", o.arr] : []), "Please verify flight times prior to departure",
  "AIRLINE", o.no, "Duration:", "1hr(s) 10min(s)", "Cabin:", "Economy", "Status:", "Confirmed",
  o.from, o.fromCity, "EMI", o.to, o.toCity, "Aircraft:", "BOEING 737-800", "Departing At:", o.t1, "Terminal:", "TERMINAL 3",
  "Arriving At:", o.t2, "Terminal:", "Not Available", "Passenger Name:", "Seats:", "eTicket Receipt(s):", "» MENSAH/AMA SERWAA MRS", o.seat ?? "Check-In Required", "0000000000000",
];
const booking = [
  "Distance (in", "Miles):", "28 DEC 2026", "05 JAN 2027 TRIP TO LAGOS, NIGERIA", "PREPARED FOR", "MENSAH/AMA SERWAA MRS",
  "RESERVATION CODE", "ABCDEF", "Agency Example", "AIRLINE RESERVATION CODE", "XYZ123 (HF)",
  ...flight({ dep: "MONDAY 28 DEC", no: "HF 0571", from: "ACC", fromCity: "ACCRA, GHANA", to: "ABJ", toCity: "ABIDJAN, COTE D'IVOIRE", t1: "11:00", t2: "12:10" }),
  ...flight({ dep: "MONDAY 28 DEC", no: "HF 0302", from: "ABJ", fromCity: "ABIDJAN, COTE D'IVOIRE", to: "LOS", toCity: "LAGOS, NIGERIA", t1: "23:30", t2: "02:00" }),
  ...flight({ dep: "TUESDAY 05 JAN", arr: "TUESDAY 05 JAN", no: "W3 0101", from: "LOS", fromCity: "LAGOS, NIGERIA", to: "ACC", toCity: "ACCRA, GHANA", t1: "08:00", t2: "08:05", seat: "12A" }),
];

describe("readItinerary", () => {
  const it1 = readItinerary(booking)!;

  it("reads the passenger and the reservation code", () => {
    expect(it1.bookingName).toBe("MENSAH/AMA SERWAA MRS");
    expect(it1.name).toBe("AMA SERWAA MENSAH");
    expect(it1.reservationCode).toBe("ABCDEF");
  });

  it("reads every flight, skipping lookalike codes such as EMI", () => {
    expect(it1.unread).toEqual([]);
    expect(it1.segments).toEqual([
      { flight: "HF 571", from: "ACC", to: "ABJ", departs: "2026-12-28T11:00", arrives: "2026-12-28T12:10" },
      { flight: "HF 302", from: "ABJ", to: "LOS", departs: "2026-12-28T23:30", arrives: "2026-12-29T02:00" },
      { flight: "W3 101", from: "LOS", to: "ACC", departs: "2027-01-05T08:00", arrives: "2027-01-05T08:05" },
    ]);
  });

  it("splits into one trip per direction", () => {
    expect(splitIntoTrips(it1.segments).map((t) => t.map((s) => s.flight))).toEqual([["HF 571", "HF 302"], ["W3 101"]]);
  });

  it("lists a flight it cannot read instead of guessing", () => {
    const broken = booking.map((s) => (s === "08:05" ? "later" : s));
    expect(readItinerary(broken)!.unread).toEqual([3]);
  });

  it("refuses files that are not itineraries", () => {
    expect(readItinerary(["PASSPORT", "REPUBLIC OF GHANA"])).toBeNull();
    expect(readItinerary([])).toBeNull();
  });
});

describe("names", () => {
  it("turns the booking name around", () => {
    expect(nameFromBooking("» LACEY/KANE ROACH")).toBe("KANE ROACH LACEY");
  });
  it("suggests a name that only misses a middle name, never a different person", () => {
    expect(isSimilarName("AMA MENSAH", "Ama Serwaa Mensah")).toBe(true);
    expect(isSimilarName("AMA MENSAH", "Mensah Ama")).toBe(false); // an exact match, not a suggestion
    expect(isSimilarName("AMA MENSAH", "Kofi Mensah")).toBe(false);
    expect(isSimilarName("MENSAH", "Ama Mensah")).toBe(false);
  });
  it("matches names in any order and case", () => {
    expect(nameKey("LACEY/KANE ROACH")).toBe(nameKey("Kane Roach Lacey"));
  });
});
