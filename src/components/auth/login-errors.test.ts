import { describe, expect, it } from "vitest";
import { classifyAuthError } from "./login-errors";

describe("classifyAuthError", () => {
  it("recognizes email confirmation errors", () => {
    expect(classifyAuthError({ code: "email_not_confirmed" })).toBe(
      "emailNotConfirmed",
    );
  });

  it.each(["Failed to fetch", "Load failed", "NetworkError"])(
    "recognizes browser network error %s",
    (message) => {
      expect(classifyAuthError({ message })).toBe("network");
    },
  );

  it("treats other authentication failures as invalid credentials", () => {
    expect(classifyAuthError({ message: "Invalid login credentials" })).toBe(
      "invalid",
    );
  });
});
