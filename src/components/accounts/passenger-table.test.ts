import { describe, expect, it } from "vitest";
import { destination, profileHref } from "./passenger-table";

describe("passenger table helpers", () => {
  it("shows the final airport of a route", () => {
    expect(destination("ACC → LHR → JFK")).toBe("JFK");
    expect(destination("ACC → JNB")).toBe("JNB");
  });

  it("links customers and client passengers to their own pages", () => {
    expect(profileHref({ id: "a", isCustomer: true })).toBe("/customers/a");
    expect(profileHref({ id: "b", isCustomer: false })).toBe("/passengers/b");
  });
});
