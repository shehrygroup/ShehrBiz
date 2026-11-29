import { describe, expect, it } from "vitest";
import { isEmployeeApproved } from "./eligibility";

describe("isEmployeeApproved", () => {
  it("allows only approved employees", () => {
    expect(isEmployeeApproved("approved")).toBe(true);
    expect(isEmployeeApproved("pending")).toBe(false);
    expect(isEmployeeApproved("rejected")).toBe(false);
    expect(isEmployeeApproved("")).toBe(false);
  });
});
