// Budgets for the two hot paths the desk calls every frame.
//
// Measured, not argued: tinybench warms each task, then reports the latency
// distribution. The report carries the machine facts, because a millisecond on
// this host is not a millisecond on the runner or on the operator's desktop.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { dirname, resolve } from "node:path";
import { Bench } from "tinybench";
import { describe, expect, it } from "vitest";
import { asEntityId } from "../../src/algebra/laws";
import { layoutCardSpread } from "../../src/deck/deck";
import { sideProfile, type MatterContributor } from "../../src/topology/matter";

let sink = 0;

// Eight pieces spread over 1600 units: a full bar, not a toy profile.
const contributors: MatterContributor[] = Array.from({ length: 8 }, (_, index) => ({
  u0: index * 190,
  u1: index * 190 + 130,
  edge: 18 + index * 3,
}));
const span = { u0: 0, u1: 1600 };
const settings = { margin: 6, fillet: 24, round: 8 };

// A hand at the deck's usual ceiling.
const cards = Array.from({ length: 120 }, (_, index) => asEntityId(`card-${index}`));
const spread = { center: { x: 640, y: 400 }, gap: 18 };

interface TaskBudget {
  name: string;
  p50Ms: number;
  p99Ms: number;
  throughput: number;
}

const bench = new Bench({ time: 750, warmupTime: 200 });
bench.add("sideProfile", () => {
  sink += sideProfile(contributors, span, settings).points.length;
});
bench.add("layoutCardSpread/120", () => {
  sink += layoutCardSpread(cards, spread).length;
});

function stats(name: string): TaskBudget {
  const task = bench.getTask(name);
  const result = task?.result;
  if (!result || !("latency" in result)) throw new Error(`no result for ${name}`);
  return {
    name,
    p50Ms: result.latency.p50,
    p99Ms: result.latency.p99,
    throughput: result.throughput.mean,
  };
}

describe("hot paths", () => {
  it("sideProfile and layoutCardSpread stay inside their budgets", async () => {
    await bench.run();
    const side = stats("sideProfile");
    const spreadStats = stats("layoutCardSpread/120");

    const report = {
      schema: "in.gnu6/ts-proof-budgets/1",
      gitHead: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      treeStatus: execFileSync("git", ["status", "--short"], { encoding: "utf8" }).trim(),
      instrument: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        cpuModel: cpus()[0]?.model ?? "unknown",
        logicalCpuCount: cpus().length,
        totalMemoryBytes: totalmem(),
      },
      methodology: {
        unit: "milliseconds-per-operation, tinybench latency",
        note: "Development-host characterization. Budgets are regression guards with a wide margin, not claims about other machines.",
      },
      budgets: {
        sideProfile: { p50Ms: 1, p99Ms: 3 },
        layoutCardSpread120: { p50Ms: 0.02, p99Ms: 0.05 },
      },
      measured: { sideProfile: side, layoutCardSpread120: spreadStats },
      sink,
    };

    const outputPath = resolve(
      process.cwd(),
      process.env.IN_GNU6_TS_PROOF_OUTPUT ?? "docs/evidence/assets/ts-proof-20261212.json",
    );
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, JSON.stringify(report, null, 2) + "\n");
    process.stdout.write(
      "IN_GNU6_TS_PROOF=" + JSON.stringify({ outputPath, side, spread: spreadStats }) + "\n",
    );

    expect(side.p50Ms).toBeLessThanOrEqual(1);
    expect(side.p99Ms).toBeLessThanOrEqual(3);
    expect(spreadStats.p50Ms).toBeLessThanOrEqual(0.02);
    expect(spreadStats.p99Ms).toBeLessThanOrEqual(0.05);
  });
});
