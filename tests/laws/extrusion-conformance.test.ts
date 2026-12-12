// biome-ignore lint/correctness/noNodejsModules: rewrites the frozen set only when asked
import { writeFileSync } from "node:fs";
// biome-ignore lint/correctness/noNodejsModules: the opt-in rewrite reads one environment variable
import process from "node:process";
import { describe, expect, it } from "vitest";
import { extrusionConformance } from "../fixtures/extrusion-conformance";
import frozen from "../fixtures/extrusion-conformance.v2.json";

const OUT = "tests/fixtures/extrusion-conformance.v2.json";

// The frozen set is what blob.in replays. If the law moves, this turns red
// until the set is rewritten on purpose and the move is recorded.
describe("dynamics · extrusion conformance v2", () => {
  const built = extrusionConformance();

  if (process.env.IN_GNU6_WRITE_EXTRUSION_CONFORMANCE === "1")
    writeFileSync(OUT, `${JSON.stringify(built, null, 1)}\n`);

  it("names its contract and covers every spring regime and every style", () => {
    expect(frozen.contract).toBe("EXTRUSION-CONFORMANCE-v2");
    expect(frozen.springs.length).toBeGreaterThanOrEqual(5);
    expect(new Set(frozen.extrusions.map((c) => c.style))).toEqual(
      new Set(["together", "depthFirst", "alongFirst"]),
    );
  });

  it("every trace reproduces, frame by frame", () => {
    expect(built.springs.length).toBe(frozen.springs.length);
    for (const [index, recorded] of frozen.springs.entries()) {
      const trace = built.springs[index]?.trace ?? [];
      expect(trace.length, recorded.name).toBe(recorded.trace.length);
      for (const [frame, [x, v]] of (recorded.trace as [number, number][]).entries()) {
        expect(Math.abs((trace[frame]?.[0] as number) - x)).toBeLessThan(1e-12);
        expect(Math.abs((trace[frame]?.[1] as number) - v)).toBeLessThan(1e-9);
      }
    }
    expect(built.extrusions.length).toBe(frozen.extrusions.length);
    for (const [index, recorded] of frozen.extrusions.entries()) {
      const trace = built.extrusions[index]?.trace ?? [];
      expect(trace.length, recorded.name).toBe(recorded.trace.length);
      for (const [frame, row] of (recorded.trace as number[][]).entries())
        for (const [k, value] of row.entries())
          expect(
            Math.abs((trace[frame]?.[k] as number) - value),
            `${recorded.name}[${frame}]`,
          ).toBeLessThan(1e-12);
    }
  });

  it("every extrusion ends grown, after closing and reopening; envelopes over five keys are covered", () => {
    for (const recorded of frozen.extrusions) {
      const last = recorded.trace.at(-1) as number[];
      const order = [...recorded.keys.along, recorded.keys.depth];
      const dst = recorded.dst as Record<string, number>;
      expect(last.slice(0, order.length), recorded.name).toEqual(order.map((k) => dst[k]));
      expect(last[order.length], recorded.name).toBe(1 + 2);
    }
    expect(frozen.extrusions.some((c) => c.keys.along.length === 4)).toBe(true);
  });
});
