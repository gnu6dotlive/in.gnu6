// The matter's laws on frames nobody wrote by hand.
//
// The enumerated proof (matter-laws.test.ts) walks 300 seeded frames; this one
// draws each frame from fast-check, so the laws are held on arbitrary
// admissible input. The helpers mirror that proof on purpose: the two tests
// share a law, not a generator.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Aabb } from "../../src/spatial/environment";
import {
  checkMatter,
  contentInsets,
  MATTER_STEP,
  type MatterFrame,
  solveMatter,
} from "../../src/topology/matter";

const unit = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

/** A chrome list on one side: every span at least 2·round plus the probes. */
const chrome = (length: number, across: number, round: number) => {
  const least = 2 * round + 4 * MATTER_STEP;
  return fc.array(
    fc.record({ r0: unit, r1: unit, r2: unit }).map(({ r0, r1, r2 }) => {
      const span = least + r1 * length * 0.4;
      const u0 = r0 * Math.max(0, length - span);
      return { u0, u1: Math.min(length, u0 + span), edge: r2 * across * 0.2 };
    }),
    { maxLength: 3 },
  );
};

const frame: fc.Arbitrary<MatterFrame> = fc
  .record({
    width: fc.double({ min: 320, max: 1620, maxExcluded: true, noNaN: true }),
    height: fc.double({ min: 320, max: 1220, maxExcluded: true, noNaN: true }),
    radius: fc.integer({ min: 0, max: 24 }),
    margin: fc.integer({ min: 0, max: 24 }),
    fillet: fc.integer({ min: 0, max: 48 }),
    round: fc.integer({ min: 0, max: 24 }),
  })
  .chain(({ width, height, radius, margin, fillet, round }) =>
    fc
      .record({
        top: chrome(width, height, round),
        bottom: chrome(width, height, round),
        left: chrome(height, width, round),
        right: chrome(height, width, round),
      })
      .map((contributors) => ({
        width,
        height,
        radius,
        settings: { margin, fillet, round },
        contributors,
      })),
  );

/** The content rectangle the matter promises, shrunk by half a pixel. */
function promisedContent(input: MatterFrame, shape: ReturnType<typeof solveMatter>): Aabb | null {
  const inset = contentInsets(shape, input.radius);
  const box = {
    minX: inset.left + 0.5,
    minY: inset.top + 0.5,
    maxX: input.width - inset.right - 0.5,
    maxY: input.height - inset.bottom - 0.5,
  };
  return box.maxX > box.minX && box.maxY > box.minY ? box : null;
}

const signedArea = (polygon: readonly { x: number; y: number }[]) => {
  let twice = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i] as { x: number; y: number };
    const b = polygon[(i + 1) % polygon.length] as { x: number; y: number };
    twice += a.x * b.y - b.x * a.y;
  }
  return twice / 2;
};

describe("matter properties", () => {
  // 200 frames cost well under a second bare, and about five seconds under
  // v8 coverage. The timeout is explicit so the instrumentation cannot turn a
  // held law into a red gate (the lesson of the enumerated 300-frame proof).
  it(
    "every admissible frame holds the laws, and pockets never sit in the promised content",
    { timeout: 20_000 },
    () => {
    fc.assert(
      fc.property(frame, (input) => {
        const shape = solveMatter(input);
        const content = promisedContent(input, shape);
        expect(checkMatter(input, shape, content ? [content] : [])).toEqual([]);
        if (!content) return;
        for (const pocket of shape.pockets) {
          for (const point of pocket) {
            expect(
              point.x > content.minX &&
                point.x < content.maxX &&
                point.y > content.minY &&
                point.y < content.maxY,
            ).toBe(false);
          }
        }
        // counter-clockwise on screen: negative shoelace area in y-down coordinates
        expect(signedArea(shape.hole)).toBeLessThan(0);
      }),
      { numRuns: 200 },
    );
  });
});
