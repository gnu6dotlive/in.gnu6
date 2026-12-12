import { AnalyticSpring, type SpringConfig } from "../../src/dynamics/spring-analytic";
import { EXTRUSION_STYLES, Extrusion, type ExtrusionPlace } from "../../src/topology/extrusion";

/**
 * The extrusion's conformance set: traces another implementation (blob.in, in
 * Rust) must reproduce frame by frame. Built here, frozen in
 * `extrusion-conformance.v1.json`; `tests/laws/extrusion-conformance.test.ts`
 * holds the two together and rewrites the file only when asked
 * (IN_GNU6_WRITE_EXTRUSION_CONFORMANCE=1), then
 * `npx biome format --write tests/fixtures/extrusion-conformance.v1.json`.
 */

const DT = 1 / 60;
const LIMIT = 400;

const springs: Record<string, SpringConfig> = {
  critical: { stiffness: 600, damping: 49, mass: 1 },
  breath: { stiffness: 380, damping: 31.2, mass: 1 },
  quick: { stiffness: 900, damping: 42, mass: 1 },
  heavy: { stiffness: 500, damping: 63.2, mass: 2 },
  over: { stiffness: 100, damping: 40, mass: 1 },
};

// a spring alone: from 0 toward 300, re-aimed at −40 on frame 12
const springCasesOf = () =>
  Object.entries(springs).map(([name, config]) => {
    const s = new AnalyticSpring(config, 0, 0.25).aim(300);
    const trace: [number, number][] = [];
    for (let i = 0; i < LIMIT; i += 1) {
      if (i === 12) s.aim(-40);
      s.advance(DT);
      trace.push([s.value, s.velocity]);
      if (s.settled) break;
    }
    return {
      name,
      config,
      epsilon: 0.25,
      dt: DT,
      from: 0,
      aims: [
        [0, 300],
        [12, -40],
      ],
      trace,
    };
  });

const SRC: ExtrusionPlace = { a: 100, b: 148, depth: 70 };
const DST: ExtrusionPlace = { a: 40, b: 260, depth: 300 };

// an extrusion: opens, closes on frame 10, reopens on frame 18, runs until grown
const extrusionCasesOf = () =>
  EXTRUSION_STYLES.flatMap((style) =>
    Object.entries(springs).map(([name, config]) => {
      const x = new Extrusion(SRC, DST, config);
      const trace: [number, number, number, number][] = [];
      for (let i = 0; i < LIMIT; i += 1) {
        if (i === 10) x.retarget({ closing: true });
        if (i === 18) x.retarget({ closing: false });
        const f = x.step(DT, { style });
        // flags: 1 settled, 2 grown, 4 gone
        trace.push([f.a, f.b, f.depth, (f.settled ? 1 : 0) + (f.grown ? 2 : 0) + (f.gone ? 4 : 0)]);
        if (i > 18 && f.settled) break;
      }
      return {
        name: `${style}-${name}`,
        style,
        config,
        dt: DT,
        src: SRC,
        dst: DST,
        events: [
          [10, "close"],
          [18, "open"],
        ],
        trace,
      };
    }),
  );

export const extrusionConformance = () => ({
  contract: "EXTRUSION-CONFORMANCE-v1",
  source: "in.gnu6 src/dynamics/spring-analytic.ts, src/topology/extrusion.ts",
  law: {
    spring:
      "analytic propagator of m·x'' + c·x' + k·(x − target) = 0 (under-, critically (|ζ−1| ≤ 1e-4) and over-damped); advance clamps dt to [0, 0.064]; settled when |x − target| ≤ ε and |v| ≤ ε·ω0, then x = target, v = 0",
    extrusion:
      "keys a, b, depth on springs with ε = 0.25; goal = closing ? src : dst, home = the other; depthFirst leads with depth when opening and with a, b when closing, alongFirst the reverse, together none; a staged group aims at home until the leading group's progress from where it turned reaches 0.6 (progress = 1 − Σ|x − goal| / Σ|from − goal|, 1 when Σ|from − goal| < 0.5); a turn (closing flips, or the goal moves by more than 0.25) records from = current; settled when every key is at rest exactly on the goal",
  },
  tolerance: { crossLanguage: 1e-6 },
  springs: springCasesOf(),
  extrusions: extrusionCasesOf(),
});
