// The engine's public surface, for a browser consumer.
//
// One namespace per area rather than a flat re-export: the modules share short
// names (`clonePose`, `assertSceneLaws`, `worldPose`), and a flat barrel would
// either collide or silently pick one. A consumer writes `engine.scene.SceneEngine`,
// which also says where the law lives.
//
// This branch sits on the extrusion law: the analytic spring and the extrusion
// are part of the surface, because the desk's matter and its motions use them.

export * as algebra from "./algebra/types";
export * as laws from "./algebra/laws";

export * as scene from "./scene/engine";
export * as hierarchy from "./scene/hierarchy";
export * as lifecycle from "./scene/lifecycle";
export * as query from "./scene/query";

export * as renderer from "./renderer/contract";
export * as delta from "./renderer/delta";
export * as continuity from "./renderer/continuity";

export * as dynamics from "./dynamics/field";
export * as clock from "./dynamics/clock";
export * as math from "./dynamics/math";
export * as spring from "./dynamics/spring-analytic";

export * as topology from "./topology/matter";
export * as extrusion from "./topology/extrusion";
export * as deformation from "./topology/deformation";
export * as contour from "./topology/contour";
export * as morph from "./topology/morph";

export * as deck from "./deck/deck";
export * as spatial from "./spatial/frame";
export * as constraints from "./spatial/constraints";
