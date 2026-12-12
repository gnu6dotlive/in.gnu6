import { describe, expect, it } from "vitest";
import {
  checkMatter,
  holeField,
  MATTER_SIDES,
  type MatterFrame,
  solveMatter,
} from "../../src/topology/matter";
import v1 from "../fixtures/matter-conformance.v1.json";
import conformance from "../fixtures/matter-conformance.v2.json";

// The conformance set is what another implementation (blob.in, in Rust) must
// reproduce. This test holds the TypeScript reference to it: if the law moves,
// this turns red until the set is regenerated on purpose
// (node scripts/matter-conformance.ts) and the move is recorded.
describe("topology · matter conformance v2 (MATTER-02)", () => {
  it("keeps v1's six cases as they were: v2 adds, it does not move the law", () => {
    for (const old of v1.cases) {
      const now = conformance.cases.find((c) => c.name === old.name);
      expect(now && JSON.stringify(now.sides)).toBe(JSON.stringify(old.sides));
      expect(now && JSON.stringify(now.field)).toBe(JSON.stringify(old.field));
    }
    const kinds = conformance.cases.flatMap((c) => Object.values(c.frame.contributors).flat()) as {
      kind?: string;
      round?: number;
    }[];
    expect(kinds.some((p) => p.kind === "card")).toBe(true);
    expect(kinds.some((p) => p.round)).toBe(true);
  });

  it("names its contract and its tolerances", () => {
    expect(conformance.contract).toBe("MATTER-CONFORMANCE-v2");
    expect(conformance.tolerance.crossLanguage).toBeLessThanOrEqual(1e-6);
    expect(conformance.cases.length).toBeGreaterThanOrEqual(11);
  });

  for (const recorded of conformance.cases)
    it(`${recorded.name}: sides, field, pockets and laws reproduce`, () => {
      const frame = recorded.frame as MatterFrame;
      const shape = solveMatter(frame);
      for (const side of MATTER_SIDES) {
        const expected = recorded.sides[side as keyof typeof recorded.sides];
        const actual = shape.sides[side];
        expect(actual.points).toHaveLength(expected.points.length);
        expect(Math.abs(actual.step - expected.step)).toBeLessThan(conformance.tolerance.sides);
        for (const [index, value] of actual.points.entries())
          expect(Math.abs(value - (expected.points[index] as number))).toBeLessThan(
            conformance.tolerance.sides,
          );
      }
      for (const [x, y, value] of recorded.field as [number, number, number][])
        expect(
          Math.abs(holeField(shape.sides, frame.width, frame.height, frame.radius, x, y) - value),
        ).toBeLessThan(conformance.tolerance.field);
      expect(shape.pockets).toHaveLength(recorded.pockets);
      expect([...new Set(checkMatter(frame, shape).map((v) => v.law))].sort()).toEqual(
        recorded.laws,
      );
    });
});
