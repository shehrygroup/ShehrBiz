import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const pkg = require(path.join(root, "package.json"));

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
    env: process.env,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function parseVitest(output) {
  const files = output.match(/Test Files\s+(\d+)\s+passed(?:\s+\|\s+(\d+)\s+failed)?/);
  const tests = output.match(/Tests\s+(\d+)\s+passed(?:\s+\|\s+(\d+)\s+failed)?/);
  return {
    filesPassed: files ? Number(files[1]) : null,
    filesFailed: files && files[2] ? Number(files[2]) : 0,
    testsPassed: tests ? Number(tests[1]) : null,
    testsFailed: tests && tests[2] ? Number(tests[2]) : 0,
  };
}

function parsePlaywright(output) {
  const passed = output.match(/(\d+)\s+passed/);
  const failed = output.match(/(\d+)\s+failed/);
  const skipped = output.match(/(\d+)\s+skipped/);
  return {
    passed: passed ? Number(passed[1]) : 0,
    failed: failed ? Number(failed[1]) : 0,
    skipped: skipped ? Number(skipped[1]) : 0,
  };
}

const git = run("git", ["rev-parse", "--short", "HEAD"]);
const branch = run("git", ["branch", "--show-current"]);
const stagingCheck = run("node", ["scripts/check-staging-config.mjs"]);
const vitest = run("npm", ["test", "--", "--maxWorkers=2"]);
const playwrightLogin = run("npx", [
  "playwright",
  "test",
  "e2e/login-validation.spec.ts",
  "--reporter=list",
]);
const playwrightAll = run("npx", ["playwright", "test", "--reporter=list"]);

const vitestMetrics = parseVitest(`${vitest.stdout}\n${vitest.stderr}`);
const loginMetrics = parsePlaywright(`${playwrightLogin.stdout}\n${playwrightLogin.stderr}`);
const allMetrics = parsePlaywright(`${playwrightAll.stdout}\n${playwrightAll.stderr}`);

const reportDir = path.join(root, "reports");
mkdirSync(reportDir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 10);
const outPath = path.join(reportDir, `test-evidence-${stamp}.md`);

const body = `# ShehryBiz test evidence — ${stamp}

- Package: \`${pkg.name}@${pkg.version}\`
- Branch: \`${(branch.stdout || "").trim() || "unknown"}\`
- Commit: \`${(git.stdout || "").trim() || "unknown"}\`
- Generated: ${new Date().toISOString()}

## Staging isolation check

- Exit code: ${stagingCheck.status}
- Result:
\`\`\`
${(stagingCheck.stdout + stagingCheck.stderr).trim() || "(no output)"}
\`\`\`

## Vitest

- Exit code: ${vitest.status}
- Files passed: **${vitestMetrics.filesPassed ?? "n/a"}**
- Files failed: **${vitestMetrics.filesFailed ?? "n/a"}**
- Tests passed: **${vitestMetrics.testsPassed ?? "n/a"}**
- Tests failed: **${vitestMetrics.testsFailed ?? "n/a"}**

## Playwright — login validation only

- Exit code: ${playwrightLogin.status}
- Passed: **${loginMetrics.passed}**
- Failed: **${loginMetrics.failed}**
- Skipped: **${loginMetrics.skipped}**

## Playwright — full suite (includes staging-gated flows)

- Exit code: ${playwrightAll.status}
- Passed: **${allMetrics.passed}**
- Failed: **${allMetrics.failed}**
- Skipped: **${allMetrics.skipped}**

## Still unverified by this evidence pack

- Physical mobile camera / gallery device capture
- Real-world print / PDF visual layout and paper output
- Credential rotation for any previously disclosed passwords
- Live production writes (intentionally out of scope)

## Notes

- Staging-gated Playwright specs skip unless \`.env.staging.local\` passes \`npm run check:staging\`.
- Do not treat skipped staging E2E as a pass.
`;

writeFileSync(outPath, body);
console.log(`Wrote ${outPath}`);
process.exitCode =
  vitest.status === 0 && playwrightLogin.status === 0 ? 0 : 1;
