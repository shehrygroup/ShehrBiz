import { describe, expect, it } from "vitest";
import { getUserErrorMessage } from "./user-error-message";

describe("getUserErrorMessage", () => {
  it("extracts native Error messages", () => {
    expect(getUserErrorMessage(new Error("Auth failed"))).toBe("Auth failed");
  });

  it("extracts message and error fields from plain objects", () => {
    expect(getUserErrorMessage({ message: "Auth failed" })).toBe("Auth failed");
    expect(getUserErrorMessage({ error: "Profile insert failed" })).toBe(
      "Profile insert failed",
    );
  });

  it("returns null when the thrown value has no useful message", () => {
    expect(getUserErrorMessage({ message: "  " })).toBeNull();
    expect(getUserErrorMessage(null)).toBeNull();
  });
});
