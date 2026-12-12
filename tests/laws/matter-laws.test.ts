import { describe, expect, it } from "vitest";
import { holeOutline, materialPath } from "../../adapters/matter-svg";
import type { Aabb } from "../../src/spatial/environment";
import {
  assignContributors,
  checkMatter,
  closeProfile,
  contentInsets,
  holeField,
  holeHolds,
  MATTER_SIDES,
  MATTER_STEP,
  type MatterContributor,
  type MatterFrame,
  type MatterSide,
  openProfile,
  regularize,
  sampleSide,
  selfIntersections,
  solveMatter,
  sideProfile,
  sideProfileFromHeight,
} from "../../src/topology/matter";

/** Deterministic frames: a linear congruential generator, seeded. */
function generator(seed: number) {
  let state = seed % 2 ** 32;
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

/**
 * An admissible frame: every chrome is at least as wide as its rounded ends
 * (2·round plus a few samples), and opposite sides leave a hole between them.
 */
function admissibleFrame(rnd: () => number): MatterFrame {
  const width = 320 + rnd() * 1300;
  const height = 320 + rnd() * 900;
  const settings = {
    margin: Math.round(rnd() * 24),
    fillet: Math.round(rnd() * 48),
    round: Math.round(rnd() * 24),
  };
  const chrome = (length: number, across: number): MatterContributor[] => {
    const out: MatterContributor[] = [];
    const count = Math.floor(rnd() * 4);
    const least = 2 * settings.round + 4 * MATTER_STEP;
    for (let index = 0; index < count; index += 1) {
      const span = least + rnd() * length * 0.4;
      const u0 = rnd() * Math.max(0, length - span);
      out.push({ u0, u1: Math.min(length, u0 + span), edge: rnd() * across * 0.2 });
    }
    return out;
  };
  return {
    width,
    height,
    radius: Math.round(rnd() * 24),
    settings,
    contributors: {
      top: chrome(width, height),
      bottom: chrome(width, height),
      left: chrome(height, width),
      right: chrome(height, width),
    },
  };
}

/** The content rectangle the matter promises, shrunk by half a pixel. */
function promisedContent(frame: MatterFrame, shape: ReturnType<typeof solveMatter>): Aabb | null {
  const inset = contentInsets(shape, frame.radius);
  const box = {
    minX: inset.left + 0.5,
    minY: inset.top + 0.5,
    maxX: frame.width - inset.right - 0.5,
    maxY: frame.height - inset.bottom - 0.5,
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

describe("topology · matter laws", () => {
  // 300 frames is the point of this test, and it costs 4–6 s depending on the
  // machine's load: on a busy runner it crossed vitest's 5 s default and turned
  // the pipeline red without a law ever failing. The timeout is therefore
  // explicit — the frames stay, the gate stops lying.
  it(
    "300 admissible frames: every law holds, the hole holds the promised content, and pockets stay out of it",
    { timeout: 20_000 },
    () => {
    const rnd = generator(7);
    let held = 0;
    for (let n = 0; n < 300; n += 1) {
      const frame = admissibleFrame(rnd);
      const shape = solveMatter(frame);
      const content = promisedContent(frame, shape);
      expect(checkMatter(frame, shape, content ? [content] : [])).toEqual([]);
      if (content) {
        held += 1;
        // pockets are free space enclosed near a corner: never where content is promised
        for (const pocket of shape.pockets)
          for (const p of pocket)
            expect(
              p.x > content.minX && p.x < content.maxX && p.y > content.minY && p.y < content.maxY,
            ).toBe(false);
        // counter-clockwise on screen: negative shoelace area in y-down coordinates
        expect(signedArea(shape.hole)).toBeLessThan(0);
      }
    }
    expect(held).toBeGreaterThan(250);
  });

  it("sampling never misses chrome: every sample inside a span is at least margin + edge", () => {
    const contributors = [
      { u0: 10.2, u1: 10.9, edge: 30 },
      { u0: 100, u1: 220.3, edge: 12 },
    ];
    const side = sampleSide(contributors, { u0: 0, u1: 400 }, 6);
    for (let index = 0; index < side.points.length; index += 1) {
      const u = index * side.step;
      for (const c of contributors)
        if (u >= c.u0 && u <= c.u1) expect(side.points[index]).toBeGreaterThanOrEqual(6 + c.edge);
    }
    // a contributor thinner than a sample is still seen by the probes
    expect(Math.max(...side.points.slice(0, 12))).toBe(36);
  });

  it("closing only adds matter, opening only removes it", () => {
    const rnd = generator(11);
    for (let n = 0; n < 50; n += 1) {
      const points = Array.from({ length: 200 }, () => 6 + (rnd() < 0.2 ? rnd() * 80 : 0));
      const radius = 1 + rnd() * 40;
      const closed = closeProfile(points, radius, MATTER_STEP);
      const opened = openProfile(points, radius, MATTER_STEP);
      points.forEach((value, index) => {
        expect(closed[index]).toBeGreaterThanOrEqual(value - 1e-9);
        expect(opened[index]).toBeLessThanOrEqual(value + 1e-9);
      });
    }
  });

  it("a valley narrower than the fillet's disk fills; a wider one keeps the bare margin", () => {
    const settings = { margin: 6, fillet: 24, round: 0 };
    const middleOf = (gap: number) => {
      const contributors = [
        { u0: 0, u1: 100, edge: 40 },
        { u0: 100 + gap, u1: 300 + gap, edge: 40 },
      ];
      const side = sampleSide(contributors, { u0: 0, u1: 400 + gap }, settings.margin);
      const points = regularize(side.points, { ...settings, step: side.step });
      return points[Math.round((100 + gap / 2) / side.step)] as number;
    };
    expect(middleOf(2 * settings.fillet - 4 * MATTER_STEP)).toBeGreaterThan(settings.margin + 1);
    expect(middleOf(2 * settings.fillet + 4 * MATTER_STEP)).toBe(settings.margin);
  });

  it("the field is negative in the hole and positive in the chrome", () => {
    const frame: MatterFrame = {
      width: 832,
      height: 556,
      radius: 18,
      settings: { margin: 6, fillet: 24, round: 8 },
      contributors: assignContributors(832, 556, [
        { minX: 0, minY: 0, maxX: 832, maxY: 64 },
        { minX: 0, minY: 516, maxX: 832, maxY: 556 },
        { minX: 460, minY: 0, maxX: 780, maxY: 234 },
      ]),
    };
    const { sides } = solveMatter(frame);
    const field = (x: number, y: number) => holeField(sides, 832, 556, 18, x, y);
    expect(field(200, 300)).toBeLessThan(0);
    expect(field(600, 120)).toBeGreaterThan(0); // inside the envelope's chrome
    expect(field(200, 30)).toBeGreaterThan(0); // inside the bar
    expect(field(200, 540)).toBeGreaterThan(0); // inside the foot
    expect(field(2, 300)).toBeGreaterThan(0); // the bare margin on the left
  });

  it("a box resting on a side is that side's chrome; on two sides it belongs to the thinner; floating is content", () => {
    const sides = assignContributors(800, 600, [
      { minX: 0, minY: 0, maxX: 800, maxY: 64 },
      { minX: 0, minY: 0, maxX: 40, maxY: 600 },
      { minX: 0, minY: 0, maxX: 120, maxY: 30 },
      { minX: 300, minY: 300, maxX: 400, maxY: 400 },
    ]);
    expect(sides.top.map((c) => c.edge)).toEqual([64, 30]);
    expect(sides.left).toEqual([{ u0: 0, u1: 600, edge: 40 }]);
    expect(sides.right).toEqual([]);
    expect(sides.bottom).toEqual([]);
  });

  it("the material, the clip and the rim are one polygon", () => {
    const frame = admissibleFrame(generator(3));
    const shape = solveMatter(frame);
    const outline = holeOutline(shape.hole);
    const material = materialPath(frame.width, frame.height, shape.hole);
    expect(material.endsWith(outline)).toBe(true);
    expect(material.startsWith("M0 0H")).toBe(true);
    expect(outline.match(/L/g)).toHaveLength(shape.hole.length - 1);
  });

  // RED is valid knowledge: a chrome narrower than its own rounded ends is eaten
  // by the opening. The oracle must say so; the solver does not hide it.
  it("known limit, recorded: chrome narrower than 2·round is eaten by the opening", () => {
    const frame: MatterFrame = {
      width: 600,
      height: 400,
      radius: 12,
      settings: { margin: 11, fillet: 9, round: 18 },
      contributors: { top: [], right: [], bottom: [{ u0: 300, u1: 316, edge: 100 }], left: [] },
    };
    const laws = checkMatter(frame, solveMatter(frame)).map((v) => v.law);
    expect(laws).toContain("MISSED_CHROME");
  });

  // causal mutations: each law must be able to turn red
  describe("mutations turn the oracle red", () => {
    const frame: MatterFrame = {
      width: 832,
      height: 556,
      radius: 18,
      settings: { margin: 6, fillet: 24, round: 8 },
      contributors: assignContributors(832, 556, [
        { minX: 0, minY: 0, maxX: 832, maxY: 64 },
        { minX: 0, minY: 516, maxX: 832, maxY: 556 },
      ]),
    };
    const base = () => structuredClone(solveMatter(frame));
    const lawsOf = (shape: ReturnType<typeof solveMatter>, content: Aabb[] = []) =>
      checkMatter(frame, shape, content).map((v) => v.law);
    const side = (shape: ReturnType<typeof solveMatter>, name: MatterSide) =>
      shape.sides[name].points;

    it("the base is green", () => {
      expect(lawsOf(base())).toEqual([]);
    });
    it("NON_FINITE_OR_NEGATIVE", () => {
      const s = base();
      side(s, "left")[40] = Number.NaN;
      expect(lawsOf(s)).toContain("NON_FINITE_OR_NEGATIVE");
    });
    it("UNSTABLE", () => {
      const s = base();
      side(s, "left")[100] = 60; // a one-sample spike the opening removes on a second pass
      expect(lawsOf(s)).toContain("UNSTABLE");
    });
    it("MISSED_CHROME", () => {
      const s = base();
      side(s, "top")[200] = 20; // the bar's middle, closer than margin + edge
      expect(lawsOf(s)).toContain("MISSED_CHROME");
    });
    it("PHANTOM_MATTER", () => {
      const s = base();
      const left = side(s, "left");
      for (let i = 150; i < 200; i += 1) left[i] = 30; // matter where nothing rests
      expect(lawsOf(s)).toContain("PHANTOM_MATTER");
    });
    it("HOLE_SELF_INTERSECTS", () => {
      const s = base();
      const a = s.hole[10];
      const b = s.hole[400];
      if (a && b) {
        s.hole[10] = b;
        s.hole[400] = a;
      }
      expect(selfIntersections(s.hole)).toBeGreaterThan(0);
      expect(lawsOf(s)).toContain("HOLE_SELF_INTERSECTS");
    });
    it("HOLE_OFF_FIELD", () => {
      const s = base();
      const p = s.hole[300];
      if (p) s.hole[300] = { x: p.x + 40, y: p.y + 40 };
      expect(lawsOf(s)).toContain("HOLE_OFF_FIELD");
    });
    it("CONTENT_ESCAPES", () => {
      const s = base();
      const box = { minX: 100, minY: 40, maxX: 300, maxY: 200 }; // its top runs under the bar
      expect(holeHolds(s.hole, box)).toBe(false);
      expect(lawsOf(s, [box])).toContain("CONTENT_ESCAPES");
    });
  });

  it("two chromes meeting near a corner enclose a pocket, reported apart from the hole", () => {
    const frame: MatterFrame = {
      width: 1614,
      height: 529,
      radius: 0,
      settings: { margin: 5, fillet: 0, round: 0 },
      contributors: {
        top: [{ u0: 142, u1: 941, edge: 50 }],
        right: [],
        bottom: [],
        left: [{ u0: 45, u1: 298, edge: 274 }],
      },
    };
    const shape = solveMatter(frame);
    expect(shape.pockets).toHaveLength(1);
    const pocket = shape.pockets[0] ?? [];
    expect(Math.max(...pocket.map((p) => p.x))).toBeLessThan(150);
    expect(Math.max(...pocket.map((p) => p.y))).toBeLessThan(60);
    expect(checkMatter(frame, shape)).toEqual([]);
    // a pocket is matter: content placed in it escapes the hole
    const inPocket = { minX: 20, minY: 15, maxX: 60, maxY: 40 };
    expect(checkMatter(frame, shape, [inPocket]).map((v) => v.law)).toEqual(["CONTENT_ESCAPES"]);
  });

  it("every side of an empty frame is the bare margin", () => {
    const frame: MatterFrame = {
      width: 400,
      height: 300,
      radius: 10,
      settings: { margin: 8, fillet: 24, round: 8 },
      contributors: { top: [], right: [], bottom: [], left: [] },
    };
    const shape = solveMatter(frame);
    for (const name of MATTER_SIDES)
      expect(new Set(shape.sides[name].points)).toEqual(new Set([8]));
    expect(checkMatter(frame, shape)).toEqual([]);
  });

  it("a height function is sampled by the same law as boxes, and never below it", () => {
    const settings = { fillet: 8, round: 8, step: 1.5 };
    const flat = (u: number) => (u >= 100 && u <= 220 ? 40 : 0);
    const fromHeight = sideProfileFromHeight(flat, { u0: 60, u1: 260 }, settings);
    const fromBoxes = sideProfile([{ u0: 100, u1: 220, edge: 32 }], { u0: 60, u1: 260 }, {
      margin: 8,
      fillet: 8,
      round: 8,
    });
    const peak = (profile: { points: readonly number[] }) => Math.max(...profile.points);
    expect(peak(fromHeight)).toBeCloseTo(peak(fromBoxes), 6);
    // the clamp: no sample of the regularized profile falls below the raw one
    const raw = sideProfileFromHeight(flat, { u0: 60, u1: 260 }, { ...settings, fillet: 0, round: 0 });
    for (let i = 0; i < fromHeight.points.length; i += 1) {
      expect(fromHeight.points[i] as number).toBeGreaterThanOrEqual(raw.points[i] as number);
    }
  });
});
