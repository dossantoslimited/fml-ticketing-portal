import { describe, expect, it } from "vitest";
import { isValidDocumentNumber, mrzDate, mrzLines, nameMatchesProfile, readMrz, readName, tidyDocumentNumber } from "./mrz";

// A fixed "today" so the tests never depend on the real date.
const TODAY = new Date("2026-12-21T00:00:00Z");

// Fictional passport and Ghana Card codes, with correct check digits.
const PASSPORT = ["P<GHAOWUSU<ANSAH<<ABENA<<<<<<<<<<<<<<<<<<<<<", "G3810275<2GHA8807191F3611029<<<<<<<<<<<<<<00"];
const CARD = ["I<GHAAB123456717108123452<<<<<", "9003015M3003013GHA<<<<<<<<<<<3", "MENSAH<<KWAME<<<<<<<<<<<<<<<<<"];

describe("reading a passport", () => {
  it("reads every field and marks each as read", () => {
    const r = readMrz(PASSPORT.join("\n"), TODAY);
    expect(r?.documentType).toBe("passport");
    expect(r?.fields).toMatchObject({
      fullName: { value: "ABENA OWUSU ANSAH", confidence: "read" },
      // G can be misread as 6 without failing the check digit, so a person always confirms it.
      documentNumber: { value: "G3810275", confidence: "uncertain" },
      nationality: { value: "Ghanaian", confidence: "read" },
      dateOfBirth: { value: "1988-07-19", confidence: "read" },
      sex: { value: "F", confidence: "read" },
      expiresOn: { value: "2036-11-02", confidence: "read" },
    });
  });

  it("always asks staff to type the issue date, which is not in the code", () => {
    expect(readMrz(PASSPORT.join("\n"), TODAY)?.fields.issuedOn).toEqual({ value: "", confidence: "not_read" });
  });

  it("copes with spaces, stray text and a missing < at the end of a line", () => {
    const messy = `REPUBLIC OF GHANA\n${PASSPORT[0].slice(0, 40).replace(/</g, " < ")}\n${PASSPORT[1].slice(0, 43)}\n`;
    expect(readMrz(messy, TODAY)?.fields.documentNumber.value).toBe("G3810275");
  });

  it("marks a misread number as uncertain instead of trusting it", () => {
    // The fifth character read as the letter O instead of 0: the check digit fails.
    const misread = PASSPORT[1].replace("G3810275", "G381O275");
    const r = readMrz(`${PASSPORT[0]}\n${misread}`, TODAY);
    expect(r?.fields.documentNumber.confidence).toBe("uncertain");
    expect(r?.fields.dateOfBirth.confidence).toBe("read");
  });

  it("returns nothing when no code is found", () => {
    expect(readMrz("A blurred photo with no readable code", TODAY)).toBeNull();
  });
});

describe("reading a Ghana Card", () => {
  it("reads the card number in its usual GHA-…-… form", () => {
    const r = readMrz(CARD.join("\n"), TODAY);
    expect(r?.documentType).toBe("ghana_card");
    expect(r?.fields.documentNumber).toEqual({ value: "GHA-710812345-2", confidence: "uncertain", note: expect.stringContaining("G and 6") });
    expect(r?.fields.fullName.value).toBe("KWAME MENSAH");
    expect(r?.fields.dateOfBirth.value).toBe("1990-03-01");
    expect(r?.fields.sex.value).toBe("M");
  });
});

describe("look-alike characters", () => {
  it("asks for a check when G was misread as 6, which the check digit cannot catch", () => {
    // Found in testing: the reader saw G3810275 as 63810275, and the check digit still passed.
    const misread = PASSPORT[1].replace("G3810275", "63810275");
    expect(readMrz(`${PASSPORT[0]}\n${misread}`, TODAY)?.fields.documentNumber).toMatchObject({ value: "63810275", confidence: "uncertain" });
  });

  it("trusts a number without look-alike characters once its check digit passes", () => {
    const line = "H1027354<7GHA8807191F3611029<<<<<<<<<<<<<<00";
    expect(readMrz(`${PASSPORT[0]}\n${line}`, TODAY)?.fields.documentNumber).toEqual({ value: "H1027354", confidence: "read" });
  });
});

describe("helpers", () => {
  it("puts two-digit years in the right century", () => {
    expect(mrzDate("880719", "birth", TODAY)).toBe("1988-07-19");
    expect(mrzDate("150101", "birth", TODAY)).toBe("2015-01-01");
    expect(mrzDate("361102", "expiry", TODAY)).toBe("2036-11-02");
    expect(mrzDate("880230", "birth", TODAY)).toBe("");
  });

  it("keeps only lines that look like code", () => {
    expect(mrzLines("REPUBLIC OF GHANA\nP<GHA  OWUSU<ANSAH<<ABENA<<<<<<<<<")).toEqual(["P<GHAOWUSU<ANSAH<<ABENA<<<<<<<<<"]);
  });

  it("tidies and checks typed document numbers", () => {
    expect(tidyDocumentNumber("passport", " g381 0275 ")).toBe("G3810275");
    expect(tidyDocumentNumber("ghana_card", "gha7108123452")).toBe("GHA-710812345-2");
    expect(isValidDocumentNumber("passport", "G3810275")).toBe(true);
    expect(isValidDocumentNumber("passport", "G38")).toBe(false);
    expect(isValidDocumentNumber("ghana_card", "GHA-710812345-2")).toBe(true);
    expect(isValidDocumentNumber("ghana_card", "710812345")).toBe(false);
  });
});

describe("names, which have no check digit", () => {
  it("reads a clean name as read", () => {
    expect(readName("OWUSU<ANSAH<<ABENA<<<<<<<<<<<<<<<<<<<<<")).toEqual({ value: "ABENA OWUSU ANSAH", clean: true });
    expect(readName("MENSAH<<GRACE<<<<<<<<<<<<<<<<<<<<<<<<<<")).toEqual({ value: "GRACE MENSAH", clean: true });
  });

  it("removes filler signs read as letters, and asks staff to check", () => {
    // Seen in testing: the < signs after the name read as K and L.
    expect(readName("OWUSU<ANSAH<<ABENAKLLLLLLLLLLLLLLLLLLKLL")).toEqual({ value: "ABENA OWUSU ANSAH", clean: false });
    expect(readName("OWUSU<ANSAH<<ABENA<CCCCLCLLLCLLLLLLLLCL")).toEqual({ value: "ABENA OWUSU ANSAH", clean: false });
  });

  it("recognises the profile name even when separators were misread", () => {
    expect(nameMatchesProfile("OWUSUSANSAHSCABENALLLLLLLLLLLLLLLLLLLLK", "Abena Owusu-Ansah")).toBe(true);
    expect(nameMatchesProfile("MENSAH<<ERICLLLLLLLLLLLLLLLLLLLLLLLLLLL", "Eric Mensah")).toBe(true);
    expect(nameMatchesProfile("OWUSUSANSAHSCABENALLLLLLLLLLLLLLLLLLLLK", "Ama Owusu")).toBe(false);
    expect(nameMatchesProfile("OWUSU<ANSAH<<ABENA<<<<<<<<<<<<<<<<<<<<<", "Abena Owusu")).toBe(false);
  });

  it("fills the name from the profile when it matches", () => {
    const misread = "P<GHAOWUSUSANSAHSCABENALLLLLLLLLLLLLLLLLLLLK\nH1027354<7GHA8807191F3611029<<<<<<<<<<<<<<00";
    expect(readMrz(misread, TODAY, "Abena Owusu-Ansah")?.fields.fullName).toMatchObject({ value: "ABENA OWUSU-ANSAH", confidence: "read" });
    expect(readMrz(misread, TODAY)?.fields.fullName.confidence).toBe("uncertain");
  });

  it("recovers a first line whose P< was misread or dropped", () => {
    const r = readMrz("CGHAOWUSU<ANSAH<<ABENA<<<<<<<<<<<<<<<<\nH1027354<7GHA8807191F3611029<<<<<<<<<<<<<<00", TODAY);
    expect(r?.fields.dateOfBirth.value).toBe("1988-07-19");
    expect(r?.fields.fullName.value).toBe("ABENA OWUSU ANSAH");
  });
});

describe("names padded after a misread", () => {
  it("does not trust a name whose filler was misread, even when the line ends in <", () => {
    // Seen in testing: the line is padded with real < signs after the misread letters.
    expect(readName("OWUSUSANSAHSKCABENACLLLLLLLLLLLLLLLL<<<<").clean).toBe(false);
    expect(readName("OWUSU<ANSAH<<ABENAKLLLLLLLLLLLLLLLL<<<<").value).toBe("ABENA OWUSU ANSAH");
  });
});

describe("Ghana Card lines with junk around them", () => {
  it("finds the three lines when the name line is too long or has junk before it", () => {
    // Seen in testing: a photo with both sides, where text from the front leaked into the lines.
    const r = readMrz("GHA1234567171\nEE I<GHAAB123456717108123452<<<<<\n9003015M3003013GHA<<<<<<<<<<<3\nMENSAH<K<KKWAME<<<<KKKLLKLKLLKLLKLKKLKLK", TODAY, "Kwame Mensah");
    expect(r?.documentType).toBe("ghana_card");
    expect(r?.fields.dateOfBirth.value).toBe("1990-03-01");
    expect(r?.fields.expiresOn.value).toBe("2030-03-01");
    expect(r?.fields.fullName).toMatchObject({ value: "KWAME MENSAH", confidence: "read" });
  });
});
