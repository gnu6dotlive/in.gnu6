// The scene's laws, as properties rather than examples.
//
// Every property here has a known counter-example: break the law in src/ and it
// fails. The generator produces arbitrary identity sets, orders and targets, so
// the law is held on inputs nobody wrote by hand.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { inspectSceneLaws } from "../../src/algebra/laws";
import { SceneEngine } from "../../src/scene/engine";
import { zeroVelocity } from "../../src/dynamics/math";
import type { EntityId, SceneEntity } from "../../src/algebra/types";
import type { SceneMutation } from "../../src/scene/engine";

const ids = (values: readonly string[]) => values.map((id) => id as EntityId);

const entity = (id: EntityId, z = 0): SceneEntity => ({
  id,
  role: "control",
  pose: { position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1 } },
  velocity: zeroVelocity(),
  shape: { kind: "rect", width: 1, height: 1, radius: 0 },
  z,
  visible: true,
  parent: null,
});

// A random mutation over a fixed identity pool: adds, removals and targets,
// each limited to identities that may or may not exist.
const mutation = fc
  .record({
    pool: fc.uniqueArray(fc.integer({ min: 0, max: 12 }), { minLength: 1, maxLength: 13 }),
    adds: fc.array(fc.integer({ min: 0, max: 12 }), { maxLength: 6 }),
    removes: fc.array(fc.integer({ min: 0, max: 12 }), { maxLength: 6 }),
    targets: fc.array(fc.integer({ min: 0, max: 12 }), { maxLength: 6 }),
  })
  .map(({ pool, adds, removes, targets }) => {
    const present = new Set<EntityId>();
    const add = ids(adds.map(String))
      .filter((id) => !present.has(id) && present.add(id))
      .map((id) => entity(id));
    const remove = ids(removes.map(String));
    const aimed = ids(targets.map(String)).map((id) => ({
      entityId: id,
      pose: { position: { x: 1, y: 2 }, rotation: 0, scale: { x: 2, y: 2 } },
      spring: { stiffness: 200, damping: 20, mass: 1 },
    }));
    return { add, remove, targets: aimed, pool: ids(pool.map(String)) } satisfies SceneMutation & {
      pool: EntityId[];
    };
  });

describe("scene properties", () => {
  it("a mutation either commits whole or is refused whole", () => {
    fc.assert(
      fc.property(mutation, (change) => {
        const engine = new SceneEngine();
        const before = engine.snapshot();
        let committed = false;
        try {
          engine.mutate({ add: change.add, remove: change.remove, targets: change.targets });
          committed = true;
        } catch {
          committed = false;
        }
        const after = engine.snapshot();
        if (committed) {
          // the laws hold on the new state, and it is a different object
          expect(inspectSceneLaws(after)).toEqual([]);
          expect(after).not.toBe(before);
          // order is a permutation of E, whatever was added or removed
          expect([...after.order].sort()).toEqual([...after.entities.keys()].sort());
        } else {
          // refused: the state is the one we had, identity for identity
          expect([...after.entities.keys()]).toEqual([...before.entities.keys()]);
          expect(after.order).toEqual(before.order);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("replaying the same log gives the same scene, frame for frame", () => {
    fc.assert(
      fc.property(fc.array(mutation, { maxLength: 12 }), (log) => {
        const run = () => {
          const engine = new SceneEngine();
          for (const change of log) {
            try {
              engine.mutate({ add: change.add, remove: change.remove });
            } catch {
              // a refused mutation is part of the log, not an error
            }
            for (let step = 0; step < 3; step += 1) engine.step(1 / 60);
          }
          const state = engine.snapshot();
          // exact, not rounded: a 1e-12 drift is exactly what this test is for
          return {
            order: [...state.order],
            time: state.time,
            poses: [...state.entities.values()].map((e) => ({
              id: e.id,
              x: e.pose.position.x,
              s: e.pose.scale.x,
            })),
          };
        };
        expect(run()).toEqual(run());
      }),
      { numRuns: 60 },
    );
  });
});
