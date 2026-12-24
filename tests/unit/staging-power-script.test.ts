import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const script = path.resolve("scripts/staging-power.sh");
const directories: string[] = [];

function setup(
  state: {
    desired?: number;
    instance?: "running" | "stopped";
    account?: string;
    autoscaling?: boolean;
    failSupabaseWait?: boolean;
    failServiceWait?: boolean;
    failPublicCheck?: boolean;
  } = {},
) {
  const dir = mkdtempSync(path.join(tmpdir(), "rasoigo-staging-power-"));
  directories.push(dir);
  const stateFile = path.join(dir, "state.json");
  const logFile = path.join(dir, "calls.log");
  writeFileSync(
    stateFile,
    JSON.stringify({
      desired: 1,
      instance: "running",
      account: "868737223037",
      ...state,
    }),
  );
  writeFileSync(
    path.join(dir, "aws"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const command = args.join(" ");
const state = JSON.parse(fs.readFileSync(process.env.TEST_STATE_FILE, "utf8"));
fs.appendFileSync(process.env.TEST_LOG_FILE, command + "\\n");
const save = () => fs.writeFileSync(process.env.TEST_STATE_FILE, JSON.stringify(state));
if (command.includes("sts get-caller-identity")) {
  console.log(state.account);
} else if (command.includes("ec2 describe-instances")) {
  console.log(JSON.stringify({ Reservations: [{ Instances: [{
    InstanceId: "i-0a8c6fd2e1877ccfc",
    RootDeviceType: "ebs",
    State: { Name: state.instance },
    Tags: [{ Key: "Environment", Value: "staging" }, { Key: "Name", Value: "rasoigo-staging-supabase" }]
  }] }] }));
} else if (command.includes("ecs describe-services")) {
  console.log(JSON.stringify({ failures: [], services: [{
    status: "ACTIVE", deploymentController: { type: "ECS" },
    desiredCount: state.desired, runningCount: state.desired, pendingCount: 0,
    deployments: [{ rolloutState: "COMPLETED" }]
  }] }));
} else if (command.includes("describe-scalable-targets")) {
  console.log(JSON.stringify({ ScalableTargets: state.autoscaling ? [{}] : [] }));
} else if (command.includes("ecs update-service")) {
  state.desired = Number(args[args.indexOf("--desired-count") + 1]);
  save();
} else if (command.includes("ec2 stop-instances")) {
  state.instance = "stopped";
  save();
} else if (command.includes("ec2 start-instances")) {
  state.instance = "running";
  save();
} else if (command.includes("elbv2 describe-target-groups")) {
  console.log("test-target-group");
} else if (command.includes("elbv2 wait target-in-service") && state.failSupabaseWait) {
  process.exit(1);
} else if (command.includes("ecs wait services-stable") && state.failServiceWait) {
  process.exit(1);
}
`,
    { mode: 0o755 },
  );
  writeFileSync(
    path.join(dir, "curl"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const state = JSON.parse(fs.readFileSync(process.env.TEST_STATE_FILE, "utf8"));
if (state.failPublicCheck) process.exit(1);
console.log(JSON.stringify({ data: [] }));
`,
    { mode: 0o755 },
  );
  const env = {
    ...process.env,
    PATH: `${dir}:${process.env.PATH}`,
    TEST_STATE_FILE: stateFile,
    TEST_LOG_FILE: logFile,
  };
  return {
    run: (...args: string[]) =>
      spawnSync("bash", [script, ...args], { encoding: "utf8", env }),
    calls: () => readFileSync(logFile, "utf8").trim().split("\n"),
  };
}

afterEach(() => {
  for (const dir of directories.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("staging compute script", () => {
  it("previews without changing AWS resources", () => {
    const test = setup();
    const result = test.run("stop");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("No changes made");
    expect(
      test.calls().some((call) => /update-service|stop-instances/.test(call)),
    ).toBe(false);
  });

  it("drains app tasks before stopping the persistent host", () => {
    const test = setup();
    const result = test.run("stop", "--apply");
    expect(result.status, result.stderr).toBe(0);
    const calls = test.calls();
    expect(
      calls.findIndex((call) => call.includes("ecs wait services-stable")),
    ).toBeLessThan(
      calls.findIndex((call) => call.includes("ec2 stop-instances")),
    );
    expect(
      calls.some((call) => /terminate-instances|delete-volume/.test(call)),
    ).toBe(false);
  });

  it("waits for Supabase before starting app tasks", () => {
    const test = setup({ desired: 0, instance: "stopped" });
    const result = test.run("start", "--apply");
    expect(result.status, result.stderr).toBe(0);
    const calls = test.calls();
    expect(
      calls.findIndex((call) => call.includes("elbv2 wait target-in-service")),
    ).toBeLessThan(
      calls.findIndex((call) => call.includes("ecs update-service")),
    );
    expect(result.stdout).toContain("service-area check passed");
  });

  it("leaves app tasks stopped when Supabase does not become healthy", () => {
    const test = setup({
      desired: 0,
      instance: "stopped",
      failSupabaseWait: true,
    });
    const result = test.run("start", "--apply");
    expect(result.status).not.toBe(0);
    expect(
      test.calls().some((call) => call.includes("ecs update-service")),
    ).toBe(false);
  });

  it("does not stop the database when app tasks fail to drain", () => {
    const test = setup({ failServiceWait: true });
    const result = test.run("stop", "--apply");
    expect(result.status).not.toBe(0);
    expect(
      test.calls().some((call) => call.includes("ec2 stop-instances")),
    ).toBe(false);
  });

  it("reports a failed database-backed public check", () => {
    const test = setup({
      desired: 0,
      instance: "stopped",
      failPublicCheck: true,
    });
    const result = test.run("start", "--apply");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("service-area check failed");
  });

  it.each([{ account: "123456789012" }, { autoscaling: true }])(
    "refuses to mutate unexpected staging configuration",
    (state) => {
      const test = setup(state);
      const result = test.run("stop", "--apply");
      expect(result.status).not.toBe(0);
      expect(
        test.calls().some((call) => /update-service|stop-instances/.test(call)),
      ).toBe(false);
    },
  );
});
