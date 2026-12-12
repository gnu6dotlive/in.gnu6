import { describe, expect, it } from "vitest";
import {
  cardSpan,
  cardTop,
  checkMatter,
  depthAlong,
  type MatterCard,
  type MatterFrame,
  sampleSide,
  solveMatter,
} from "../../src/topology/matter";

// MATTER-02: the law learns what decklab's matter needed (QUESTLOG MATTER-02,
// decklabv3 Q-42): cards (rotated rounded boxes, inflated by the margin), boxes
// with rounded corners, a bezel apart from the margin, a side that keeps its raw
// samples; and states that a box flush with a corner needs nothing of its own.

const W = 900;
const H = 500;
const SETTINGS = { margin: 6, fillet: 24, round: 8, bezel: 0, keepRaw: true };

// a fanned hand along the bottom side: cards turned on an arc (v = distance from the bottom edge)
const fan = (n: number): MatterCard[] =>
  Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2;
    return {
      kind: "card",
      u: 450 + k * 44,
      v: 40 + 12 * Math.cos(k / 3),
      a: 24,
      b: 34,
      r: 6,
      th: -k * 0.12,
    };
  });

// signed distance from a point of the side's frame to a card (negative inside)
function cardDistance(card: MatterCard, u: number, v: number): number {
  const r = Math.min(card.r, card.a, card.b);
  const c = Math.cos(-card.th);
  const s = Math.sin(-card.th);
  const du = u - card.u;
  const dv = v - card.v;
  const lx = Math.abs(du * c - dv * s) - (card.a - r);
  const ly = Math.abs(du * s + dv * c) - (card.b - r);
  return Math.hypot(Math.max(lx, 0), Math.max(ly, 0)) + Math.min(Math.max(lx, ly), 0) - r;
}

const frameOf = (
  bottom: MatterFrame["contributors"]["bottom"],
  settings = SETTINGS,
): MatterFrame => ({
  width: W,
  height: H,
  radius: 18,
  settings,
  contributors: { top: [], right: [], bottom, left: [] },
});

describe("topology · matter 02 — cards, rounded boxes, bezel, raw kept, flush corners", () => {
  it("a fanned hand of cards is matter the oracle accepts", () => {
    const frame = frameOf(fan(7));
    const shape = solveMatter(frame);
    expect(checkMatter(frame, shape)).toEqual([]);
    expect(shape.pockets).toHaveLength(0);
  });

  it("the contour keeps the margin from every card all around, not only straight across", () => {
    const cards = fan(7);
    const shape = solveMatter(frameOf(cards));
    let worst = Number.POSITIVE_INFINITY;
    for (const p of shape.hole) {
      if (p.y < H - 140) continue;
      const v = H - p.y;
      for (const card of cards) worst = Math.min(worst, cardDistance(card, p.x, v));
    }
    // the traced polygon is within a step of the field
    expect(worst).toBeGreaterThan(SETTINGS.margin - 1.6);
  });

  it("a card's top is its inflated outline: at its centre, v + b + margin; it spans its corners plus the reach", () => {
    const card: MatterCard = { kind: "card", u: 100, v: 50, a: 20, b: 30, r: 5, th: 0 };
    expect(cardTop(card, 6, 100)).toBeCloseTo(50 + 30 + 6, 9);
    expect(cardSpan(card, 6)).toEqual([100 - 15 - 11, 100 + 15 + 11]);
    expect(cardTop(card, 6, 200)).toBe(Number.NEGATIVE_INFINITY);
  });

  it("without the margin's inflation the same hand would break the margin (the test bites)", () => {
    const cards = fan(7);
    const shape = solveMatter(frameOf(cards, { ...SETTINGS, margin: 0 }));
    let worst = Number.POSITIVE_INFINITY;
    for (const p of shape.hole)
      if (p.y >= H - 140)
        for (const card of cards) worst = Math.min(worst, cardDistance(card, p.x, H - p.y));
    expect(worst).toBeLessThan(SETTINGS.margin - 1.6);
  });

  it("a rounded box rounds its far corners; a square one (v1) does not", () => {
    const square = solveMatter(
      frameOf([{ u0: 300, u1: 500, edge: 80 }], { ...SETTINGS, round: 0, fillet: 0 }),
    );
    const rounded = solveMatter(
      frameOf([{ u0: 300, u1: 500, edge: 80, round: 16 }], { ...SETTINGS, round: 0, fillet: 0 }),
    );
    expect(depthAlong(square.sides.bottom, 302)).toBeCloseTo(86, 6);
    expect(depthAlong(rounded.sides.bottom, 302)).toBeLessThan(86 - 6);
    expect(depthAlong(rounded.sides.bottom, 400)).toBeCloseTo(86, 6);
  });

  it("a side that keeps its raw samples is never below them; the oracle holds every piece to its depth", () => {
    const pieces = [...fan(5), { u0: 380, u1: 520, edge: 150, round: 12 }];
    const frame = frameOf(pieces);
    const shape = solveMatter(frame);
    const raw = sampleSide(pieces, { u0: 0, u1: W }, SETTINGS.margin, 1.5, 0);
    for (const [index, value] of shape.sides.bottom.points.entries())
      expect(value).toBeGreaterThanOrEqual((raw.points[index] as number) - 1e-12);
    expect(checkMatter(frame, shape)).toEqual([]);
    // mutated: the side drops under the block, the oracle names it
    const broken = {
      ...shape,
      sides: {
        ...shape.sides,
        bottom: {
          ...shape.sides.bottom,
          points: shape.sides.bottom.points.map((v, i) =>
            i * 1.5 > 430 && i * 1.5 < 470 ? v - 20 : v,
          ),
        },
      },
    };
    expect(checkMatter(frame, broken).map((v) => v.law)).toContain("MISSED_CHROME");
  });

  it("the bezel is the depth where nothing rests; a phantom is measured against it", () => {
    const frame = frameOf([{ u0: 400, u1: 500, edge: 40 }], { ...SETTINGS, bezel: 3 });
    const shape = solveMatter(frame);
    expect(depthAlong(shape.sides.bottom, 50)).toBe(3);
    expect(depthAlong(shape.sides.top, 450)).toBe(3);
    expect(checkMatter(frame, shape)).toEqual([]);
  });

  it("a box flush with a corner needs no case of its own: running past the side's end, the side keeps its depth there and the field closes the corner", () => {
    // (its own rounded end lies beyond the frame, as decklab's flush envelope runs 40 px past it)
    const frame = frameOf([{ u0: 600, u1: W + 40, edge: 120, round: 12 }]);
    const shape = solveMatter(frame);
    const points = shape.sides.bottom.points;
    expect(points.at(-1)).toBeCloseTo(126, 6);
    expect(checkMatter(frame, shape)).toEqual([]);
    expect(shape.pockets).toHaveLength(0);
    // the hole's lowest point near the right side is above the box: the corner forms over it
    const nearRight = shape.hole.filter((p) => p.x > W - 30);
    expect(Math.max(...nearRight.map((p) => p.y))).toBeLessThanOrEqual(H - 126 + 1.6);
  });
});
