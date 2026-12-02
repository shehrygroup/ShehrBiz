import { describe, expect, it } from "vitest";
import {
  getMissingR2EnvironmentVariables,
  R2_REQUIRED_ENVIRONMENT_VARIABLES,
} from "./config";

describe("getMissingR2EnvironmentVariables", () => {
  it("reports all missing required variables in a stable order", () => {
    expect(getMissingR2EnvironmentVariables({})).toEqual([
      ...R2_REQUIRED_ENVIRONMENT_VARIABLES,
    ]);
  });

  it("ignores the optional endpoint and treats blank required values as missing", () => {
    expect(
      getMissingR2EnvironmentVariables({
        R2_ACCOUNT_ID: "account",
        R2_ACCESS_KEY_ID: "key",
        R2_SECRET_ACCESS_KEY: "secret",
        R2_BUCKET_NAME: "bucket",
        R2_ENDPOINT: "",
      }),
    ).toEqual([]);

    expect(
      getMissingR2EnvironmentVariables({
        R2_ACCOUNT_ID: " ",
        R2_ACCESS_KEY_ID: "key",
        R2_SECRET_ACCESS_KEY: "secret",
        R2_BUCKET_NAME: "bucket",
      }),
    ).toEqual(["R2_ACCOUNT_ID"]);
  });
});
