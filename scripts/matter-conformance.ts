//! MATTER-01: write the matter's conformance set, the cases another
//! implementation (blob.in, in Rust) must reproduce. Deterministic: the same
//! source gives the same bytes. Run: node scripts/matter-conformance.ts &&
//! npx biome format --write tests/fixtures/matter-conformance.v1.json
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

const OUT = "tests/fixtures/matter-conformance.v1.json";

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
  contract: "MATTER-CONFORMANCE-v1",
  source: "in.gnu6 src/topology/matter.ts",
  law: {
    sampling: `step = span / ceil(span / ${MATTER_STEP}); five probes per sample at offsets -0.5, -0.25, 0, 0.25, 0.5; depth = margin + max(0, edge) over contributors whose [u0, u1] holds the probe, else margin`,
    morphology:
      "disk of radius r restricted to one dimension, lift sqrt(max(0, r² − d²)) over reach = round(r / step) samples; close = erode(dilate); open = dilate(erode); regularize = max(0, open(close(p, fillet), round))",
    depthAlong: "linear between samples, clamped at both ends",
    field:
      "top = dTop(x) − y, bottom = y − (h − dBottom(x)), left = dLeft(y) − x, right = x − (w − dRight(y)); a ≥ b the two largest; q = (a + r, b + r); f = |max(q, 0)| + min(q.a, 0) − r; f < 0 inside the hole",
  },
  tolerance: { sides: 1e-9, field: 1e-9, crossLanguage: 1e-6 },
  cases,
};

writeFileSync(OUT, `${JSON.stringify(document, null, 1)}\n`);
