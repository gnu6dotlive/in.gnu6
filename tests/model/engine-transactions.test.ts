// Transactional behaviours the mutation run found unasserted: empty defaults,
// removal cascades, refusals, and the step clamp.
import { describe, expect, it } from "vitest";
import { asEntityId } from "../../src/algebra/laws";
import type { EntityId, SceneEntity } from "../../src/algebra/types";
import { zeroVelocity } from "../../src/dynamics/math";
import { SceneEngine } from "../../src/scene/engine";

const id = (value: string) => asEntityId(value);

const entity = (value: EntityId): SceneEntity => ({
  id: value,
  role: "control",
  pose: { position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
  velocity: zeroVelocity(),
  shape: { kind: "rect", width: 10, height: 10, radius: 0 },
  z: 0,
  visible: true,
  parent: null,
});

describe("scene engine transactions", () => {
  it("starts with every collection empty", () => {
    const state = new SceneEngine().snapshot();
    expect([...state.entities.keys()]).toEqual([]);
    expect(state.order).toEqual([]);
    expect(state.relations).toEqual([]);
    expect([...state.targets.keys()]).toEqual([]);
    expect(state.fields).toEqual([]);
  });

  it("removing an entity drops its target, its relations and its order slot", () => {
    const a = id("a");
    const b = id("b");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a), entity(b)] });
    engine.mutate({
      relations: [{ kind: "attached", from: a, to: b }],
      targets: [
        {
          entityId: a,
          pose: { position: { x: 5, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
          spring: { stiffness: 200, damping: 20, mass: 1 },
        },
        {
          entityId: b,
          pose: { position: { x: 5, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
          spring: { stiffness: 200, damping: 20, mass: 1 },
        },
      ],
    });

    const state = engine.mutate({ remove: [b] });
    expect(state.order).toEqual([a]);
    expect(state.relations).toEqual([]);
    expect([...state.targets.keys()]).toEqual([a]);
    expect(state.targets.has(b)).toBe(false);
    expect(state.entities.has(b)).toBe(false);
  });

  it("keeps a relation between two entities when an unrelated one leaves", () => {
    const a = id("a");
    const b = id("b");
    const c = id("c");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a), entity(b), entity(c)] });
    engine.mutate({ relations: [{ kind: "attached", from: a, to: b }] });
    const state = engine.mutate({ remove: [c] });
    expect(state.relations).toEqual([{ kind: "attached", from: a, to: b }]);
  });

  it("removing an unknown identity leaves the order intact", () => {
    const a = id("a");
    const b = id("b");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a), entity(b)] });
    // A blind splice at -1 would drop b; the guard is the contract.
    const state = engine.mutate({ remove: [id("ghost")] });
    expect(state.order).toEqual([a, b]);
  });

  it("refuses a target for an entity that is not in the scene", () => {
    const a = id("a");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a)] });
    expect(() =>
      engine.setTarget({
        entityId: id("ghost"),
        pose: { position: { x: 1, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
        spring: { stiffness: 200, damping: 20, mass: 1 },
      }),
    ).toThrow(/Target owner is not in scene/);
    expect(engine.snapshot().targets.size).toBe(0);
  });

  it("refuses a relation to an entity that is not in the scene", () => {
    const a = id("a");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a)] });
    expect(() =>
      engine.mutate({ relations: [{ kind: "attached", from: a, to: id("ghost") }] }),
    ).toThrow(/RELATION_ENDPOINTS_EXIST/);
    expect(engine.snapshot().relations).toEqual([]);
  });

  it("clearTarget drops the target and keeps the entity", () => {
    const a = id("a");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a)] });
    engine.setTarget({
      entityId: a,
      pose: { position: { x: 5, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
      spring: { stiffness: 200, damping: 20, mass: 1 },
    });
    const state = engine.clearTarget(a);
    expect(state.targets.size).toBe(0);
    expect(state.entities.has(a)).toBe(true);
    expect(state.order).toEqual([a]);
  });

  it("does not call an unknown entity or an untargeted entity settled", () => {
    const a = id("a");
    const engine = new SceneEngine();
    expect(engine.isTargetSettled(id("ghost"))).toBe(false);
    engine.mutate({ add: [entity(a)] });
    expect(engine.isTargetSettled(a)).toBe(false);
  });

  it("settleTarget refuses an unknown entity and an untargeted entity", () => {
    const a = id("a");
    const engine = new SceneEngine();
    expect(() => engine.settleTarget(id("ghost"))).toThrow(/Unknown scene entity/);
    engine.mutate({ add: [entity(a)] });
    expect(() => engine.settleTarget(a)).toThrow(/no target/);
  });

  it("clamps a long frame to 1/15 s, and a zero frame is the same state", () => {
    const a = id("a");
    const engine = new SceneEngine();
    engine.mutate({ add: [entity(a)] });
    engine.setTarget({
      entityId: a,
      pose: { position: { x: 10, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
      spring: { stiffness: 200, damping: 20, mass: 1 },
    });

    const stepped = engine.step(10);
    expect(stepped.time).toBe(1 / 15);

    const before = engine.snapshot();
    expect(engine.step(0)).toBe(before);
    expect(engine.snapshot().time).toBe(1 / 15);
  });
});
