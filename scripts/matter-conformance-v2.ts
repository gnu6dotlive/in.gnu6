//! MATTER-02: write the matter's conformance set v2, the cases another
//! implementation (blob.in, in Rust) must reproduce: v1's six cases, unchanged,
//! and the pieces MATTER-02 adds (cards, rounded boxes, a bezel apart from the
//! margin, a side that keeps its raw samples, a box flush with a corner).
//! Deterministic: the same source gives the same bytes. Run:
//! node scripts/matter-conformance-v2.ts &&
//! npx biome format --write tests/fixtures/matter-conformance.v2.json
// biome-ignore lint/correctness/noNodejsModules: a local Node CLI that writes one fixture
import { writeFileSync } from "node:fs";
import {
  checkMatter,
  holeField,
  MATTER_SIDES,
  MATTER_STEP,
  type MatterFrame,
  solveMatter,
} from "../src/topology/matter.ts";

const OUT = "tests/fixtures/matter-conformance.v2.json";

// a fanned hand along the bottom side (v: distance from the bottom edge)
const fan = (n: number, at: number) =>
  Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2;
    return {
      kind: "card" as const,
      u: at + k * 44,
      v: 40 + 12 * Math.cos(k / 3),
      a: 24,
      b: 34,
      r: 6,
      th: -k * 0.12,
    };
  });
const DECK = { margin: 6, fillet: 24, round: 8, bezel: 0, keepRaw: true };

const frames: { name: string; frame: MatterFrame }[] = [
  {
    name: "empty",
    frame: {
      width: 240,
      height: 160,
      radius: 12,
      settings: { margin: 8, fillet: 24, round: 8 },
      contributors: { top: [], right: [], bottom: [], left: [] },
    },
  },
  {
    name: "bar-and-foot",
    frame: {
      width: 320,
      height: 200,
      radius: 18,
      settings: { margin: 6, fillet: 24, round: 8 },
      contributors: {
        top: [{ u0: 0, u1: 320, edge: 40 }],
        right: [],
        bottom: [{ u0: 0, u1: 320, edge: 24 }],
        left: [],
      },
    },
  },
  {
    name: "envelope-under-a-module",
    frame: {
      width: 360,
      height: 240,
      radius: 18,
      settings: { margin: 6, fillet: 24, round: 8 },
      contributors: {
        top: [
          { u0: 0, u1: 360, edge: 40 },
          { u0: 190, u1: 330, edge: 120 },
        ],
        right: [],
        bottom: [{ u0: 0, u1: 360, edge: 24 }],
        left: [],
      },
    },
  },
  {
    name: "narrow-valley-filled",
    frame: {
      width: 300,
      height: 180,
      radius: 10,
      settings: { margin: 4, fillet: 24, round: 4 },
      contributors: {
        top: [
          { u0: 20, u1: 120, edge: 50 },
          { u0: 150, u1: 280, edge: 50 },
        ],
        right: [],
        bottom: [],
        left: [{ u0: 60, u1: 140, edge: 30 }],
      },
    },
  },
  {
    name: "corner-pocket",
    frame: {
      width: 400,
      height: 300,
      radius: 0,
      settings: { margin: 5, fillet: 0, round: 0 },
      contributors: {
        top: [{ u0: 60, u1: 300, edge: 40 }],
        right: [],
        bottom: [],
        left: [{ u0: 30, u1: 200, edge: 120 }],
      },
    },
  },
  {
    name: "narrow-chrome-eaten",
    frame: {
      width: 300,
      height: 200,
      radius: 12,
      settings: { margin: 11, fillet: 9, round: 18 },
      contributors: { top: [], right: [], bottom: [{ u0: 150, u1: 166, edge: 60 }], left: [] },
    },
  },
  {
    name: "fanned-hand",
    frame: {
      width: 640,
      height: 360,
      radius: 18,
      settings: DECK,
      contributors: { top: [], right: [], bottom: fan(7, 320), left: [] },
    },
  },
  {
    name: "rounded-envelope-under-a-band",
    frame: {
      width: 480,
      height: 300,
      radius: 18,
      settings: DECK,
      contributors: {
        top: [],
        right: [],
        bottom: [],
        left: [
          { u0: -1, u1: 301, edge: 54 },
          { u0: 90, u1: 230, edge: 160, round: 10 },
        ],
      },
    },
  },
  {
    name: "flush-with-a-corner",
    frame: {
      width: 480,
      height: 300,
      radius: 18,
      settings: DECK,
      contributors: {
        top: [],
        right: [],
        bottom: [],
        left: [
          { u0: -1, u1: 301, edge: 54 },
          { u0: -40, u1: 160, edge: 180, round: 10 },
        ],
      },
    },
  },
  {
    name: "hand-and-sheet",
    frame: {
      width: 640,
      height: 360,
      radius: 18,
      settings: DECK,
      contributors: {
        top: [],
        right: [],
        bottom: [...fan(5, 300), { u0: 240, u1: 400, edge: 200, round: 10 }],
        left: [],
      },
    },
  },
  {
    name: "bezel-apart-from-margin",
    frame: {
      width: 320,
      height: 200,
      radius: 12,
      settings: { margin: 6, fillet: 24, round: 8, bezel: 2 },
      contributors: {
        top: [{ u0: 100, u1: 220, edge: 30, round: 10 }],
        right: [],
        bottom: [],
        left: [],
      },
    },
  },
];

const FIELD_GRID = 16;

const cases = frames.map(({ name, frame }) => {
  const shape = solveMatter(frame);
  const field: [number, number, number][] = [];
  for (let y = 0; y <= frame.height; y += FIELD_GRID)
    for (let x = 0; x <= frame.width; x += FIELD_GRID)
      field.push([x, y, holeField(shape.sides, frame.width, frame.height, frame.radius, x, y)]);
  return {
    name,
    frame,
    sides: Object.fromEntries(MATTER_SIDES.map((side) => [side, shape.sides[side]])),
    field,
    pockets: shape.pockets.length,
    laws: [...new Set(checkMatter(frame, shape).map((v) => v.law))].sort(),
  };
});

const document = {
  contract: "MATTER-CONFORMANCE-v2",
  source: "in.gnu6 src/topology/matter.ts",
  law: {
    sampling: `step = span / ceil(span / ${MATTER_STEP}); five probes per sample at offsets -0.5, -0.25, 0, 0.25, 0.5; depth = the largest piece depth at the probe, else bezel (default margin)`,
    pieces:
      "a box { u0, u1, edge, round? }: top = margin + max(0, edge); without round, top over [u0, u1]; with round, r = min(round, (u1 − u0) / 2, top) and at distance din < r from an end, top − r + sqrt(r² − (r − din)²). A card { kind: card, u, v, a, b, r, th }: r' = min(r, a, b), reach = r' + margin, inner corners (±(a − r'), ±(b − r')) turned by th about (u, v); depth = the highest of the corners' circles of radius reach and of the inner edges pushed out by reach along their outward normals; span = corners' u ± reach",
    morphology:
      "disk of radius r restricted to one dimension, lift sqrt(max(0, r² − d²)) over reach = round(r / step) samples; close = erode(dilate); open = dilate(erode); regularize = max(0, open(close(p, fillet), round)), and with keepRaw max(0, max(open(close(p, fillet), round), p))",
    depthAlong: "linear between samples, clamped at both ends",
    field:
      "top = dTop(x) − y, bottom = y − (h − dBottom(x)), left = dLeft(y) − x, right = x − (w − dRight(y)); a ≥ b the two largest; q = (a + r, b + r); f = |max(q, 0)| + min(q.a, 0) − r; f < 0 inside the hole",
  },
  tolerance: { sides: 1e-9, field: 1e-9, crossLanguage: 1e-6 },
  cases,
};

writeFileSync(OUT, `${JSON.stringify(document, null, 1)}\n`);
