// Two contracts of the scene engine that the first mutation run found toothless:
// the settle comparison at its exact threshold, and the shape copy in setShape.
import { describe, expect, it } from "vitest";
import { asEntityId } from "../../src/algebra/laws";
import type { PolygonShape, Pose2, PoseTarget, SceneEntity, Vec2 } from "../../src/algebra/types";
import { zeroVelocity } from "../../src/dynamics/math";
import { isEntityTargetSettled, SceneEngine, type SettleThresholds } from "../../src/scene/engine";

const id = asEntityId("subject");

const thresholds: SettleThresholds = { position: 1, rotation: 0.5, scale: 0.5, velocity: 0.5 };

const pose = (overrides: Partial<Pose2> = {}): Pose2 => ({
  position: { x: 0, y: 0 },
  rotation: 0,
  scale: { x: 1, y: 1 },
  ...overrides,
});

const entity = (overrides: Partial<SceneEntity> = {}): SceneEntity => ({
  id,
  role: "control",
  pose: pose(),
  velocity: zeroVelocity(),
  shape: { kind: "rect", width: 10, height: 10, radius: 0 },
  z: 0,
  visible: true,
  parent: null,
  ...overrides,
});

const target = (aim: Pose2): PoseTarget => ({
  entityId: id,
  pose: aim,
  spring: { stiffness: 200, damping: 20, mass: 1 },
});

const settled = (current: SceneEntity, aim: Pose2) =>
  isEntityTargetSettled(current, target(aim), thresholds);

describe("settle thresholds", () => {
  it("settles at the threshold and refuses one step past it, dimension by dimension", () => {
    // Exactly at each threshold: the comparison is inclusive.
    expect(settled(entity(), pose({ position: { x: 1, y: 0 } }))).toBe(true);
    expect(settled(entity(), pose({ rotation: 0.5 }))).toBe(true);
    expect(settled(entity(), pose({ scale: { x: 1.5, y: 1 } }))).toBe(true);
    expect(settled(entity({ velocity: { ...zeroVelocity(), linear: { x: 0.5, y: 0 } } }), pose())).toBe(
      true,
    );

    // One step past each threshold: no single dimension can settle the entity.
    expect(settled(entity(), pose({ position: { x: 1 + 1e-9, y: 0 } }))).toBe(false);
    expect(settled(entity(), pose({ rotation: 0.5 + 1e-9 }))).toBe(false);
    expect(settled(entity(), pose({ scale: { x: 1.5 + 1e-9, y: 1 } }))).toBe(false);
    expect(
      settled(entity({ velocity: { ...zeroVelocity(), linear: { x: 0.5 + 1e-9, y: 0 } } }), pose()),
    ).toBe(false);
  });
});

describe("setShape copies the geometry", () => {
  it("stores a polygon deep-equal to the input, and neither one can mutate the other", () => {
    const engine = new SceneEngine();
    engine.mutate({
      add: [
        entity({
          shape: {
            kind: "polygon",
            closed: true,
            vertices: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
              { x: 10, y: 10 },
            ],
          },
        }),
      ],
    });

    const input: PolygonShape = {
      kind: "polygon",
      closed: true,
      vertices: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 6 },
      ],
    };
    const stored = engine.setShape(id, input).entities.get(id)?.shape;
    expect(stored).toEqual(input);
    expect(stored).not.toBe(input);
    if (stored?.kind !== "polygon") throw new Error("the stored shape is not a polygon");
    expect(stored.closed).toBe(true);
    expect(stored.vertices).not.toBe(input.vertices);
    expect(stored.vertices[0]).not.toBe(input.vertices[0]);

    const foreign = stored.vertices[0] as Vec2 & { x: number };
    foreign.x = 99;
    expect(input.vertices[0]?.x).toBe(1);
  });

  it("stores a rect as a copy, not as the caller's object", () => {
    const engine = new SceneEngine();
    engine.mutate({ add: [entity()] });
    const rect = { kind: "rect" as const, width: 20, height: 10, radius: 2 };
    const stored = engine.setShape(id, rect).entities.get(id)?.shape;
    expect(stored).toEqual(rect);
    expect(stored).not.toBe(rect);
  });
});
