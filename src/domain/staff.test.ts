import { describe, expect, it } from "vitest";
import { passwordIsAcceptable } from "./auth-policy";
import { staffChangeProblem, staffStatus, temporaryPassword, type ChangeCheck } from "./staff";

const base: ChangeCheck = { actorId: "me", targetId: "them", targetRole: "staff", targetActive: true, activeAdmins: 2 };

describe("staff changes", () => {
  it("allows normal changes", () => {
    expect(staffChangeProblem("role", { ...base, newRole: "staff_admin" })).toBeNull();
    expect(staffChangeProblem("deactivate", base)).toBeNull();
    expect(staffChangeProblem("reset_verification", base)).toBeNull();
  });

  it("stops people changing their own role, account or verification", () => {
    const self = { ...base, targetId: "me" };
    expect(staffChangeProblem("role", { ...self, newRole: "it" })).toMatch(/own role/);
    expect(staffChangeProblem("deactivate", self)).toMatch(/own account/);
    expect(staffChangeProblem("reset_verification", self)).toMatch(/own verification/);
    expect(staffChangeProblem("reset_password", self)).toBeNull();
  });

  it("always keeps one active Staff Admin", () => {
    const onlyAdmin = { ...base, targetRole: "staff_admin" as const, activeAdmins: 1 };
    expect(staffChangeProblem("role", { ...onlyAdmin, newRole: "staff" })).toMatch(/only Staff Admin/);
    expect(staffChangeProblem("deactivate", onlyAdmin)).toMatch(/only Staff Admin/);
    expect(staffChangeProblem("role", { ...onlyAdmin, activeAdmins: 2, newRole: "staff" })).toBeNull();
  });

  it("needs an active account for resets and unlocking", () => {
    const off = { ...base, targetActive: false };
    expect(staffChangeProblem("unlock", off)).toMatch(/Reactivate/);
    expect(staffChangeProblem("reactivate", off)).toBeNull();
    expect(staffChangeProblem("reactivate", base)).toMatch(/already active/);
  });
});

describe("temporary passwords", () => {
  it("always meet the password rules and avoid the person's name", () => {
    let seed = 7;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 200; i++) {
      const p = temporaryPassword("Ama Ofori", random);
      expect(p).toHaveLength(14);
      expect(passwordIsAcceptable(p, "Ama Ofori")).toBe(true);
    }
  });
});

describe("staff status", () => {
  const now = new Date("2026-12-22T10:00:00Z");
  it("shows the most important state", () => {
    expect(staffStatus({ active: false, lockedUntil: null, mustChangePassword: false }, now)).toBe("deactivated");
    expect(staffStatus({ active: true, lockedUntil: "2026-12-22T10:05:00Z", mustChangePassword: false }, now)).toBe("locked");
    expect(staffStatus({ active: true, lockedUntil: "2026-12-22T09:55:00Z", mustChangePassword: false }, now)).toBe("active");
    expect(staffStatus({ active: true, lockedUntil: null, mustChangePassword: true }, now)).toBe("invited");
  });
});
