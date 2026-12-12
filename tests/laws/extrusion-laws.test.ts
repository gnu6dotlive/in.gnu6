import { describe, expect, it } from "vitest";
import {
  AnalyticSpring,
  canonical,
  propagator,
  type SpringConfig,
  springStep,
  springStepRamp,
} from "../../src/dynamics/spring-analytic";
import {
  contentClip,
  EXTRUSION_STYLES,
  Extrusion,
  type ExtrusionFrame,
  type ExtrusionStyle,
  extrusionContributor,
  NECK_KEYS,
} from "../../src/topology/extrusion";
import { checkMatter, type MatterFrame, solveMatter } from "../../src/topology/matter";

const fromRatio = (w0: number, zeta: number, mass = 1): SpringConfig => ({
  stiffness: w0 * w0 * mass,
  damping: 2 * zeta * w0 * mass,
  mass,
});

const multiply = (a: number[][], b: number[][]) =>
  a.map((row) =>
    [0, 1].map(
      (j) =>
        (row[0] as number) * (b[0]?.[j] as number) + (row[1] as number) * (b[1]?.[j] as number),
    ),
  );

// the springs a consumer would name: critical, a breath past, quick, heavy
const CONFIGS: Record<string, SpringConfig> = {
  critical: { stiffness: 600, damping: 49, mass: 1 },
  breath: { stiffness: 380, damping: 31.2, mass: 1 },
  quick: { stiffness: 900, damping: 42, mass: 1 },
  heavy: { stiffness: 500, damping: 63.2, mass: 2 },
};

describe("dynamics · analytic spring laws (the native shell's, from its equations)", () => {
  it("propagators compose, and their determinant decays as the damping says, in every regime", () => {
    for (const zeta of [0.4, 1, 1.5]) {
      const config = fromRatio(12, zeta);
      const combined = multiply(propagator(config, 0.021), propagator(config, 0.013));
      const direct = propagator(config, 0.034);
      for (let r = 0; r < 2; r += 1)
        for (let c = 0; c < 2; c += 1)
          expect(Math.abs((combined[r]?.[c] as number) - (direct[r]?.[c] as number))).toBeLessThan(
            1e-9,
          );
      const det = direct[0][0] * direct[1][1] - direct[0][1] * direct[1][0];
      expect(Math.abs(det - Math.exp(-2 * zeta * 12 * 0.034))).toBeLessThan(1e-9);
    }
  });

  it("two steps are one: the motion does not depend on the frame rate", () => {
    const state = { position: -3, velocity: 5 };
    for (const damping of [4, 20, 40]) {
      const config = { stiffness: 100, damping, mass: 1 };
      const stepped = springStep(config, springStep(config, state, 7, 0.013), 7, 0.021);
      const direct = springStep(config, state, 7, 0.034);
      expect(Math.abs(stepped.position - direct.position)).toBeLessThan(1e-9);
      expect(Math.abs(stepped.velocity - direct.velocity)).toBeLessThan(1e-9);
    }
  });

  it("a ramp is followed with its steady lag −2ζv/ω0", () => {
    const config = fromRatio(10, 0.8);
    const lag = (-2 * 0.8 * 3) / 10;
    const next = springStepRamp(config, { position: lag, velocity: 3 }, 0, 3, 0.25);
    expect(Math.abs(next.position - (3 * 0.25 + lag))).toBeLessThan(1e-9);
    expect(Math.abs(next.velocity - 3)).toBeLessThan(1e-9);
  });

  it("a new target keeps the position and the velocity", () => {
    const s = new AnalyticSpring(CONFIGS.breath as SpringConfig, 0);
    s.aim(100);
    for (let i = 0; i < 5; i += 1) s.advance(1 / 60);
    const before = { ...s.state };
    s.aim(-40);
    expect(s.state).toEqual(before);
    expect(s.velocity).not.toBe(0);
  });

  it("every named spring lands exactly on its target, at rest; critical damping never overshoots", () => {
    for (const [name, config] of Object.entries(CONFIGS)) {
      const s = new AnalyticSpring(config, 0, 0.25).aim(300);
      let peak = 0;
      for (let i = 0; i < 600 && !s.settled; i += 1) peak = Math.max(peak, s.advance(1 / 60).value);
      expect(s.settled, name).toBe(true);
      expect(s.value).toBe(300);
      if (canonical(config)[1] >= 1) expect(peak, name).toBeLessThanOrEqual(300);
    }
  });

  it("a stalled clock does not jump; reduced motion lands at once", () => {
    const config = CONFIGS.quick as SpringConfig;
    const long = new AnalyticSpring(config, 0).aim(100).advance(10);
    const capped = new AnalyticSpring(config, 0).aim(100).advance(0.064);
    expect(long.state).toEqual(capped.state);
    expect(new AnalyticSpring(config, 0).aim(100).advance(1 / 60, true).settled).toBe(true);
  });

  it("an invalid spring is refused, not guessed", () => {
    expect(() => new AnalyticSpring({ stiffness: 0, damping: 1, mass: 1 })).toThrow(RangeError);
    expect(() => new AnalyticSpring({ stiffness: 1, damping: -1, mass: 1 })).toThrow(RangeError);
  });
});

const SRC = { a: 100, b: 148, depth: 70 };
const DST = { a: 40, b: 260, depth: 300 };
const run = (
  x: Extrusion,
  style: ExtrusionStyle,
  each?: (frame: ExtrusionFrame, index: number) => void,
  n = 900,
) => {
  let frame = x.step(0, { style });
  for (let i = 0; i < n; i += 1) {
    frame = x.step(1 / 60, { style });
    each?.(frame, i);
    if (frame.settled) break;
  }
  return frame;
};

describe("topology · extrusion laws", () => {
  it("opening starts at the footprint and lands on the surface, exactly, in every style and spring", () => {
    for (const style of EXTRUSION_STYLES)
      for (const config of Object.values(CONFIGS)) {
        const x = new Extrusion(SRC, DST, config);
        expect(x.current()).toEqual(SRC);
        const frame = run(x, style);
        expect(frame.grown).toBe(true);
        expect({ a: frame.a, b: frame.b, depth: frame.depth }).toEqual(DST);
      }
  });

  it("depthFirst raises the depth at the footprint's width first; alongFirst widens the neck first", () => {
    let early: ExtrusionFrame | undefined;
    run(new Extrusion(SRC, DST, CONFIGS.critical as SpringConfig), "depthFirst", (f, i) => {
      if (i === 3) early = f;
    });
    expect(early && early.depth > 120 && early.b - early.a < 60).toBe(true);
    let wide: ExtrusionFrame | undefined;
    run(new Extrusion(SRC, DST, CONFIGS.critical as SpringConfig), "alongFirst", (f, i) => {
      if (i === 3) wide = f;
    });
    expect(wide && wide.b - wide.a > 100 && wide.depth < 90).toBe(true);
    let both: ExtrusionFrame | undefined;
    run(new Extrusion(SRC, DST, CONFIGS.critical as SpringConfig), "together", (f, i) => {
      if (i === 3) both = f;
    });
    expect(both && both.depth > 120 && both.b - both.a > 100).toBe(true);
  });

  it("closing goes back into the footprint, and is gone only once whole; the turn has no jump", () => {
    for (const style of EXTRUSION_STYLES) {
      const x = new Extrusion(SRC, DST, CONFIGS.breath as SpringConfig);
      for (let i = 0; i < 8; i += 1) x.step(1 / 60, { style });
      const before = x.current();
      const speed = x.velocity();
      x.retarget({ closing: true });
      expect(x.current()).toEqual(before);
      expect(x.velocity()).toEqual(speed);
      let goneEarly = false;
      const frame = run(x, style, (f) => {
        const home = f.a === SRC.a && f.b === SRC.b && f.depth === SRC.depth;
        if (f.gone && !home) goneEarly = true;
      });
      expect(goneEarly).toBe(false);
      expect(frame.gone).toBe(true);
      expect({ a: frame.a, b: frame.b, depth: frame.depth }).toEqual(SRC);
    }
  });

  it("reopened while it goes home, it turns from where it is, not from the footprint", () => {
    const x = new Extrusion(SRC, DST, CONFIGS.breath as SpringConfig);
    run(x, "together");
    x.retarget({ closing: true });
    for (let i = 0; i < 6; i += 1) x.step(1 / 60);
    const midway = x.current();
    expect(midway.depth).toBeGreaterThan(SRC.depth + 50);
    x.retarget({ closing: false });
    const next = x.step(1 / 60);
    expect(Math.abs(next.depth - midway.depth)).toBeLessThan(40);
    expect(run(x, "together").grown).toBe(true);
  });

  it("migrating to another source keeps the motion; reduced motion lands at once", () => {
    const x = new Extrusion(SRC, DST, CONFIGS.quick as SpringConfig);
    for (let i = 0; i < 10; i += 1) x.step(1 / 60);
    const at = x.current();
    x.retarget({ src: { a: 400, b: 448, depth: 70 }, dst: { a: 330, b: 560, depth: 280 } });
    expect(x.current()).toEqual(at);
    const frame = run(x, "together");
    expect({ a: frame.a, b: frame.b, depth: frame.depth }).toEqual({ a: 330, b: 560, depth: 280 });
    const y = new Extrusion(SRC, DST, CONFIGS.heavy as SpringConfig);
    const reduced = y.step(1 / 60, { reduced: true });
    expect(reduced.grown).toBe(true);
    expect(reduced.depth).toBe(300);
  });

  it("an extrusion is a contributor the matter draws and its oracle accepts, frame by frame", () => {
    const x = new Extrusion(
      { a: 520, b: 600, depth: 40 },
      { a: 420, b: 720, depth: 260 },
      CONFIGS.breath as SpringConfig,
    );
    const bar = { u0: 0, u1: 960, edge: 40 };
    run(x, "depthFirst", (f) => {
      const frame: MatterFrame = {
        width: 960,
        height: 640,
        radius: 18,
        settings: { margin: 6, fillet: 24, round: 8 },
        contributors: { top: [bar, extrusionContributor(f)], right: [], bottom: [], left: [] },
      };
      const laws = checkMatter(frame, solveMatter(frame)).map((v) => v.law);
      // a neck narrower than its rounded ends is the matter's known limit, not a defect here
      const neck = Math.abs(f.b - f.a);
      if (neck >= 2 * frame.settings.round + 6) expect(laws).toEqual([]);
    });
  });

  it("an envelope (a neck at its source, a body farther along) extrudes over five keys", () => {
    const keys = { along: ["ma", "mb", "ba", "bb"], depth: "depth" } as const;
    const foot = { ma: 200, mb: 216, ba: 200, bb: 216, depth: 0 };
    const open = { ma: 180, mb: 236, ba: 120, bb: 420, depth: 260 };
    for (const style of EXTRUSION_STYLES) {
      const x = new Extrusion(foot, open, CONFIGS.breath as SpringConfig, {
        along: [...keys.along],
        depth: keys.depth,
      });
      let early: ReturnType<typeof x.step> | undefined;
      let frame = x.step(0, { style });
      for (let i = 0; i < 900 && !frame.settled; i += 1) {
        frame = x.step(1 / 60, { style });
        if (i === 3) early = frame;
      }
      expect(frame.grown, style).toBe(true);
      expect(x.current()).toEqual(open);
      if (style === "depthFirst") expect(early && early.bb - early.ba < 60).toBe(true);
      if (style === "alongFirst") expect(early && early.depth < 60).toBe(true);
      x.retarget({ closing: true });
      for (let i = 0; i < 900 && !frame.gone; i += 1) frame = x.step(1 / 60, { style });
      expect(x.current()).toEqual(foot);
    }
  });

  it("jump stands at a place at once, at rest; keys must be distinct", () => {
    const x = new Extrusion(SRC, DST, CONFIGS.quick as SpringConfig);
    for (let i = 0; i < 4; i += 1) x.step(1 / 60);
    x.retarget({ dst: { a: 0, b: 500, depth: 200 } }).jump({ a: 0, b: 500, depth: 200 });
    expect(x.current()).toEqual({ a: 0, b: 500, depth: 200 });
    expect(x.velocity()).toEqual({ a: 0, b: 0, depth: 0 });
    expect(x.step(1 / 60).grown).toBe(true);
    expect(
      () =>
        new Extrusion(SRC, DST, CONFIGS.quick as SpringConfig, {
          along: ["a", "a"],
          depth: "depth",
        }),
    ).toThrow(RangeError);
    expect(NECK_KEYS.along).toEqual(["a", "b"]);
  });

  it("content is clipped to the drawn matter, uncovered in place or carried by its edge", () => {
    const box = { a: 50, b: 250, bottom: 80, top: 290 };
    const drawn = { a: 100, b: 200, depth: 200 };
    expect(contentClip(box, drawn, 10, false)).toEqual({
      shift: 0,
      a: 60,
      b: 60,
      top: 100,
      bottom: 0,
    });
    const carried = contentClip(box, drawn, 10, true);
    expect(carried.shift).toBe(-100);
    expect(carried.top).toBe(0);
    expect(carried.bottom).toBe(100); // never below its own foot
    // fully drawn, nothing is clipped
    expect(contentClip(box, { a: 0, b: 400, depth: 400 }, 10, false)).toEqual({
      shift: 0,
      a: 0,
      b: 0,
      top: 0,
      bottom: 0,
    });
  });
});
