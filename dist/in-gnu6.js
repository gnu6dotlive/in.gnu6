//#region \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
//#endregion
//#region src/algebra/types.ts
var types_exports = /* @__PURE__ */ __exportAll({});
//#endregion
//#region src/dynamics/math.ts
var math_exports = /* @__PURE__ */ __exportAll({
	EPSILON: () => EPSILON,
	add: () => add,
	clamp: () => clamp$1,
	distance: () => distance,
	integrateScalar: () => integrateScalar,
	magnitude: () => magnitude,
	mul: () => mul,
	springAcceleration: () => springAcceleration,
	sub: () => sub,
	validPose: () => validPose,
	vec: () => vec,
	zeroVelocity: () => zeroVelocity
});
var EPSILON = 1e-6;
var vec = (x = 0, y = 0) => ({
	x,
	y
});
function add(a, b) {
	return {
		x: a.x + b.x,
		y: a.y + b.y
	};
}
function sub(a, b) {
	return {
		x: a.x - b.x,
		y: a.y - b.y
	};
}
function mul(v, scalar) {
	return {
		x: v.x * scalar,
		y: v.y * scalar
	};
}
function magnitude(v) {
	return Math.hypot(v.x, v.y);
}
function distance(a, b) {
	return magnitude(sub(a, b));
}
function clamp$1(value, min, max) {
	return Math.min(Math.max(value, min), max);
}
function zeroVelocity() {
	return {
		linear: vec(),
		angular: 0,
		scale: vec()
	};
}
function validPose(pose) {
	return [
		pose.position.x,
		pose.position.y,
		pose.rotation,
		pose.scale.x,
		pose.scale.y
	].every(Number.isFinite) && pose.scale.x > 0 && pose.scale.y > 0;
}
/**
* Solve acceleration from the damped spring equation:
*
*   m x'' + c x' + k(x - target) = 0
*
* therefore:
*
*   x'' = (-c x' - k(x - target)) / m
*/
function springAcceleration(position, velocity, target, stiffness, damping, mass) {
	const safeMass = Math.max(EPSILON, mass);
	return (-damping * velocity - stiffness * (position - target)) / safeMass;
}
/**
* Semi-implicit Euler:
*
*   v[n+1] = v[n] + a[n] dt
*   x[n+1] = x[n] + v[n+1] dt
*
* Updating velocity first is materially more stable for damped springs than
* explicit Euler at interactive frame rates. This stability property is useful
* across both affine and contour dynamics.
*/
function integrateScalar(position, velocity, target, dt, stiffness, damping, mass) {
	const nextVelocity = velocity + springAcceleration(position, velocity, target, stiffness, damping, mass) * dt;
	return {
		velocity: nextVelocity,
		position: position + nextVelocity * dt
	};
}
//#endregion
//#region src/algebra/laws.ts
var laws_exports = /* @__PURE__ */ __exportAll({
	asEntityId: () => asEntityId,
	assertSceneLaws: () => assertSceneLaws,
	inspectSceneLaws: () => inspectSceneLaws
});
function asEntityId(value) {
	if (!value) throw new Error("Entity identity must be non-empty");
	return value;
}
/**
* Valid scene states form a subset Ω of all structurally representable states:
*
*   Ω = { s | L1(s) and L2(s) and ... and Ln(s) }
*
* Mutation is allowed only if the resulting state remains in Ω.
* There is intentionally no ALLOW_PARTIAL branch: an invalid state is not a
* weaker success; it is outside the scene algebra.
*/
function inspectSceneLaws(state) {
	const violations = [];
	const entityIds = new Set(state.entities.keys());
	const orderedIds = new Set(state.order);
	if (orderedIds.size !== state.order.length) violations.push({
		law: "ORDER_IS_INJECTIVE",
		detail: "scene order contains duplicate identity"
	});
	const sameCardinality = orderedIds.size === entityIds.size;
	const sameMembers = [...entityIds].every((id) => orderedIds.has(id));
	if (!sameCardinality || !sameMembers) violations.push({
		law: "ORDER_IS_PERMUTATION_OF_ENTITIES",
		detail: "scene order and entity set differ"
	});
	for (const entity of state.entities.values()) {
		if (!validPose(entity.pose)) violations.push({
			law: "POSE_IS_FINITE_WITH_POSITIVE_SCALE",
			detail: "invalid pose for " + entity.id
		});
		if (entity.parent && !state.entities.has(entity.parent)) violations.push({
			law: "PARENT_BELONGS_TO_ENTITY_SET",
			detail: entity.id + " refers to missing parent " + entity.parent
		});
	}
	/**
	* Parent is a partial function parent : E ⇀ E.
	*
	* Admissibility requires every repeated parent walk to terminate at null:
	*
	*   ∀e∈E, ∃n≥0 : parentⁿ(e) = null
	*
	* A cycle would make composed world pose undefined, so it is rejected at
	* scene admission rather than discovered later by a renderer/query.
	*/
	for (const id of entityIds) {
		const seen = /* @__PURE__ */ new Set();
		let cursor = id;
		while (cursor) {
			if (seen.has(cursor)) {
				violations.push({
					law: "HIERARCHY_IS_ACYCLIC",
					detail: "parent cycle reaches " + cursor + " from " + id
				});
				break;
			}
			seen.add(cursor);
			cursor = state.entities.get(cursor)?.parent ?? null;
		}
	}
	/**
	* R is a set of semantic triples:
	*
	*   R ⊆ K × E × E
	*
	* Therefore multiplicity of the same triple is invalid.
	*/
	const relationKeys = /* @__PURE__ */ new Set();
	for (const relation of state.relations) {
		if (!validRelationKind(relation.kind)) violations.push({
			law: "RELATION_KIND_IS_EXPLICIT",
			detail: "relation kind must be attached or ext:<name>, received " + JSON.stringify(relation.kind)
		});
		const relationKey = relation.kind + "\0" + relation.from + "\0" + relation.to;
		if (relationKeys.has(relationKey)) violations.push({
			law: "RELATIONS_ARE_SET",
			detail: "duplicate relation " + relation.kind + ": " + relation.from + " -> " + relation.to
		});
		relationKeys.add(relationKey);
		if (!state.entities.has(relation.from) || !state.entities.has(relation.to)) violations.push({
			law: "RELATION_ENDPOINTS_EXIST",
			detail: relation.kind + ": " + relation.from + " -> " + relation.to
		});
	}
	for (const [id, target] of state.targets) if (id !== target.entityId || !state.entities.has(id)) violations.push({
		law: "TARGET_HAS_EXACT_ENTITY_OWNER",
		detail: "inconsistent target owner " + id
	});
	return violations;
}
function validRelationKind(kind) {
	if (kind === "attached") return true;
	if (!kind.startsWith("ext:")) return false;
	return kind.length > 4;
}
function assertSceneLaws(state) {
	const violations = inspectSceneLaws(state);
	if (violations.length === 0) return;
	throw new Error(violations.map((violation) => violation.law + ": " + violation.detail).join("\n"));
}
//#endregion
//#region src/dynamics/spring-analytic.ts
var spring_analytic_exports = /* @__PURE__ */ __exportAll({
	AnalyticSpring: () => AnalyticSpring,
	MAX_SPRING_STEP: () => MAX_SPRING_STEP,
	SPRING_EPSILON: () => SPRING_EPSILON,
	canonical: () => canonical,
	propagator: () => propagator,
	springSettled: () => springSettled,
	springStep: () => springStep,
	springStepRamp: () => springStepRamp,
	validSpring: () => validSpring
});
var SPRING_EPSILON = .001;
/** The longest step a single advance takes: a stalled clock does not jump through a wall of time. */
var MAX_SPRING_STEP = .064;
/** Natural angular frequency ω0 and damping ratio ζ. */
function canonical({ stiffness, damping, mass }) {
	return [Math.sqrt(stiffness / mass), damping / (2 * Math.sqrt(stiffness * mass))];
}
function validSpring(config) {
	const positive = (x) => Number.isFinite(x) && x > 0;
	return positive(config.stiffness) && positive(config.mass) && Number.isFinite(config.damping) && config.damping >= 0;
}
/** The exact transition matrix over `dt` seconds, for a constant target. */
function propagator(config, dt) {
	const [w0, z] = canonical(config);
	if (z < .9999) {
		const decay = z * w0;
		const wd = w0 * Math.sqrt(1 - z * z);
		const e = Math.exp(-decay * dt);
		const s = Math.sin(wd * dt);
		const c = Math.cos(wd * dt);
		const so = s / wd;
		return [[e * (c + decay * so), e * so], [-e * w0 * w0 * so, e * (c - decay * so)]];
	}
	if (z > 1.0001) {
		const sum = z + Math.sqrt(z * z - 1);
		const slow = -w0 / sum;
		const fast = -w0 * sum;
		const den = slow - fast;
		const es = Math.exp(slow * dt);
		const ef = Math.exp(fast * dt);
		return [[(-fast * es + slow * ef) / den, (es - ef) / den], [slow * fast * (ef - es) / den, (slow * es - fast * ef) / den]];
	}
	const e = Math.exp(-w0 * dt);
	return [[e * (1 + w0 * dt), e * dt], [-e * w0 * w0 * dt, e * (1 - w0 * dt)]];
}
/** One step toward a fixed target. */
function springStep(config, state, target, dt) {
	const p = propagator(config, dt);
	const d = state.position - target;
	return {
		position: target + p[0][0] * d + p[0][1] * state.velocity,
		velocity: p[1][0] * d + p[1][1] * state.velocity
	};
}
/** One step toward a target moving at a constant speed (a dragged edge), with its steady lag. */
function springStepRamp(config, state, target, targetVelocity, dt) {
	const [w0, z] = canonical(config);
	const lag = -2 * z * targetVelocity / w0;
	const d = state.position - target - lag;
	const v = state.velocity - targetVelocity;
	const p = propagator(config, dt);
	return {
		position: target + targetVelocity * dt + lag + p[0][0] * d + p[0][1] * v,
		velocity: targetVelocity + p[1][0] * d + p[1][1] * v
	};
}
/** Settled: the position within ε of the target, the speed within ε·ω0. */
function springSettled(config, state, target, epsilon = SPRING_EPSILON) {
	const [w0] = canonical(config);
	return Number.isFinite(epsilon) && epsilon >= 0 && Math.abs(state.position - target) <= epsilon && Math.abs(state.velocity) <= epsilon * w0;
}
/**
* A spring that holds its state. `aim` changes the target and keeps the motion;
* `advance` moves it by `dt` seconds (clamped to MAX_SPRING_STEP); once settled it
* lands exactly on the target, at rest. Reduced motion lands at once.
* `epsilon` is in the animated unit.
*/
var AnalyticSpring = class {
	config;
	target;
	state;
	epsilon;
	constructor(config, value = 0, epsilon = SPRING_EPSILON) {
		if (!validSpring(config)) throw new RangeError("a spring needs positive stiffness and mass");
		this.config = config;
		this.target = value;
		this.state = {
			position: value,
			velocity: 0
		};
		this.epsilon = epsilon;
	}
	get value() {
		return this.state.position;
	}
	get velocity() {
		return this.state.velocity;
	}
	get settled() {
		return this.state.position === this.target && this.state.velocity === 0;
	}
	aim(target) {
		this.target = target;
		return this;
	}
	snap(value) {
		this.target = value;
		this.state = {
			position: value,
			velocity: 0
		};
		return this;
	}
	advance(dt, reduced = false) {
		if (reduced) return this.snap(this.target);
		const step = Math.min(Math.max(dt, 0), MAX_SPRING_STEP);
		this.state = springStep(this.config, this.state, this.target, step);
		if (springSettled(this.config, this.state, this.target, this.epsilon)) this.state = {
			position: this.target,
			velocity: 0
		};
		return this;
	}
};
//#endregion
//#region src/scene/engine.ts
var engine_exports = /* @__PURE__ */ __exportAll({
	DEFAULT_SETTLE_THRESHOLDS: () => DEFAULT_SETTLE_THRESHOLDS,
	SceneEngine: () => SceneEngine,
	isEntityTargetSettled: () => isEntityTargetSettled
});
var DEFAULT_SETTLE_THRESHOLDS = {
	position: .001,
	rotation: .001,
	scale: .001,
	velocity: .001
};
/**
* SceneEngine owns time integration, not product intent.
*
* It does not know what a "Dock", "menu" or "window" is.
* It only knows:
*
*   - finite identity set E
*   - relation set R
*   - deterministic order permutation π(E)
*   - target map T : E ⇀ P
*   - continuous state evolution
*
* Surface adapters may propose targets, but they may not bypass these laws.
*/
var SceneEngine = class {
	state;
	constructor(initial) {
		this.state = {
			time: initial?.time ?? 0,
			entities: initial?.entities ?? /* @__PURE__ */ new Map(),
			relations: initial?.relations ?? [],
			order: initial?.order ?? [],
			targets: initial?.targets ?? /* @__PURE__ */ new Map(),
			fields: initial?.fields ?? []
		};
		assertSceneLaws(this.state);
	}
	snapshot() {
		return this.state;
	}
	/**
	* Transactional scene mutation.
	*
	* If E is the current identity set:
	*
	*   E' = (E ∪ add) \ remove
	*
	* The mutation commits only after E', R', order' and T' satisfy all laws.
	* This makes invalid intermediate graph states unobservable.
	*/
	mutate(change) {
		const entities = new Map(this.state.entities);
		const order = [...this.state.order];
		const targets = new Map(this.state.targets);
		for (const id of change.remove ?? []) {
			entities.delete(id);
			targets.delete(id);
			const index = order.indexOf(id);
			if (index >= 0) order.splice(index, 1);
		}
		for (const entity of change.add ?? []) {
			if (entities.has(entity.id)) throw new Error("Duplicate scene identity: " + entity.id);
			entities.set(entity.id, entity);
			order.push(entity.id);
		}
		for (const target of change.targets ?? []) {
			if (!entities.has(target.entityId)) throw new Error("Target owner is not in scene: " + target.entityId);
			targets.set(target.entityId, target);
		}
		const relations = change.relations ?? this.state.relations.filter((relation) => entities.has(relation.from) && entities.has(relation.to));
		const next = {
			...this.state,
			entities,
			order,
			targets,
			relations
		};
		assertSceneLaws(next);
		this.state = next;
		return next;
	}
	setTarget(target) {
		return this.mutate({ targets: [target] });
	}
	clearTarget(id) {
		const targets = new Map(this.state.targets);
		targets.delete(id);
		const next = {
			...this.state,
			targets
		};
		assertSceneLaws(next);
		this.state = next;
		return next;
	}
	/**
	* Replace only the geometric representation of an existing subject.
	*
	* Identity, traversal order, pose, velocity, parentage and active target are
	* preserved. This is the scene-level bridge required by continuous topology
	* morphing:
	*
	*   same subject id
	*   + evolving Shape2
	*   != remove(old) + add(new)
	*/
	setShape(id, shape) {
		const entity = this.state.entities.get(id);
		if (!entity) throw new Error("Unknown scene entity: " + id);
		const entities = new Map(this.state.entities);
		entities.set(id, {
			...entity,
			shape: cloneShape$1(shape)
		});
		const next = {
			...this.state,
			entities
		};
		assertSceneLaws(next);
		this.state = next;
		return next;
	}
	/**
	* Settled is a relation between current dynamic state and its exact target.
	*
	* Elapsed time is not evidence of sleep.
	*
	* An entity is settled only when:
	* - positional error is small;
	* - rotational error is small;
	* - scale error is small;
	* - every velocity component is small.
	*/
	isTargetSettled(id, thresholds = DEFAULT_SETTLE_THRESHOLDS) {
		const entity = this.state.entities.get(id);
		const target = this.state.targets.get(id);
		if (!entity || !target) return false;
		return isEntityTargetSettled(entity, target, thresholds);
	}
	/**
	* Direct settle is a traversal policy, not a different destination.
	*
	* Reduced-motion consumers may choose this path:
	*
	*   current pose -> exact target pose
	*
	* while preserving the same target declaration in scene state.
	*/
	settleTarget(id) {
		const entity = this.state.entities.get(id);
		const target = this.state.targets.get(id);
		if (!entity) throw new Error("Unknown scene entity: " + id);
		if (!target) throw new Error("Scene entity has no target: " + id);
		const entities = new Map(this.state.entities);
		entities.set(id, {
			...entity,
			pose: {
				position: { ...target.pose.position },
				rotation: target.pose.rotation,
				scale: { ...target.pose.scale }
			},
			velocity: zeroVelocity()
		});
		const next = {
			...this.state,
			entities
		};
		assertSceneLaws(next);
		this.state = next;
		return next;
	}
	/**
	* Advance every targeted entity by one bounded simulation step.
	*
	* We clamp dt because a suspended tab can resume with an arbitrarily large
	* wall-clock delta. Physics time is a model choice, not an obligation to
	* replay seconds of missed integration in one frame.
	*/
	step(dtSeconds) {
		const dt = Math.min(1 / 15, Math.max(0, dtSeconds));
		if (dt === 0) return this.state;
		const entities = new Map(this.state.entities);
		for (const [id, target] of this.state.targets) {
			const entity = entities.get(id);
			if (!entity) continue;
			entities.set(id, integrateEntity(entity, target, dt));
		}
		const next = {
			...this.state,
			time: this.state.time + dt,
			entities
		};
		assertSceneLaws(next);
		this.state = next;
		return next;
	}
};
function isEntityTargetSettled(entity, target, thresholds = DEFAULT_SETTLE_THRESHOLDS) {
	const positionError = Math.hypot(entity.pose.position.x - target.pose.position.x, entity.pose.position.y - target.pose.position.y);
	const scaleError = Math.max(Math.abs(entity.pose.scale.x - target.pose.scale.x), Math.abs(entity.pose.scale.y - target.pose.scale.y));
	const velocity = Math.max(Math.abs(entity.velocity.linear.x), Math.abs(entity.velocity.linear.y), Math.abs(entity.velocity.angular), Math.abs(entity.velocity.scale.x), Math.abs(entity.velocity.scale.y));
	return positionError <= thresholds.position && Math.abs(entity.pose.rotation - target.pose.rotation) <= thresholds.rotation && scaleError <= thresholds.scale && velocity <= thresholds.velocity;
}
function cloneShape$1(shape) {
	if (shape.kind === "rect") return { ...shape };
	return {
		kind: "polygon",
		closed: true,
		vertices: shape.vertices.map((point) => ({ ...point }))
	};
}
function integrateEntity(entity, target, dt) {
	const law = target.spring;
	const at = (position, velocity, aim) => springStep(law, {
		position,
		velocity
	}, aim, dt);
	const x = at(entity.pose.position.x, entity.velocity.linear.x, target.pose.position.x);
	const y = at(entity.pose.position.y, entity.velocity.linear.y, target.pose.position.y);
	const rotation = at(entity.pose.rotation, entity.velocity.angular, target.pose.rotation);
	const scaleX = at(entity.pose.scale.x, entity.velocity.scale.x, target.pose.scale.x);
	const scaleY = at(entity.pose.scale.y, entity.velocity.scale.y, target.pose.scale.y);
	const pose = {
		position: {
			x: x.position,
			y: y.position
		},
		rotation: rotation.position,
		scale: {
			x: scaleX.position,
			y: scaleY.position
		}
	};
	return {
		...entity,
		pose,
		velocity: {
			linear: {
				x: x.velocity,
				y: y.velocity
			},
			angular: rotation.velocity,
			scale: {
				x: scaleX.velocity,
				y: scaleY.velocity
			}
		}
	};
}
//#endregion
//#region src/scene/hierarchy.ts
var hierarchy_exports = /* @__PURE__ */ __exportAll({
	assertAcyclicHierarchy: () => assertAcyclicHierarchy,
	composePose: () => composePose,
	worldPose: () => worldPose
});
/**
* Parent relation must form a forest, never an arbitrary directed graph.
*
* If parent : E ⇀ E, then:
*
*   for every e in E, repeated parent(e) must terminate at null.
*
* Equivalently, the directed parent graph is acyclic.
*
* This matters because world transforms are function composition along the
* unique ancestor path. A cycle would make world pose undefined.
*/
function assertAcyclicHierarchy(state) {
	for (const id of state.entities.keys()) {
		const seen = /* @__PURE__ */ new Set();
		let cursor = id;
		while (cursor) {
			if (seen.has(cursor)) throw new Error("Scene hierarchy contains cycle at " + cursor);
			seen.add(cursor);
			cursor = state.entities.get(cursor)?.parent ?? null;
		}
	}
}
/**
* Compose child pose into parent pose.
*
* Scale is component-wise.
* Rotation is additive.
* Position is first scaled in parent space, then rotated, then translated.
*
* Given parent transform T_p and child local point x:
*
*   world(x) = p + R(theta_p) S_p x
*
* This is enough for card groups / deck containers without importing renderer
* matrix types into the semantic engine.
*/
function composePose(parent, child) {
	const scaledX = child.position.x * parent.scale.x;
	const scaledY = child.position.y * parent.scale.y;
	const cos = Math.cos(parent.rotation);
	const sin = Math.sin(parent.rotation);
	return {
		position: {
			x: parent.position.x + scaledX * cos - scaledY * sin,
			y: parent.position.y + scaledX * sin + scaledY * cos
		},
		rotation: parent.rotation + child.rotation,
		scale: {
			x: parent.scale.x * child.scale.x,
			y: parent.scale.y * child.scale.y
		}
	};
}
function worldPose(state, id) {
	assertAcyclicHierarchy(state);
	const chain = [];
	let cursor = state.entities.get(id);
	if (!cursor) throw new Error("Unknown scene entity " + id);
	while (cursor) {
		chain.push(cursor.pose);
		cursor = cursor.parent ? state.entities.get(cursor.parent) : void 0;
	}
	return chain.reverse().reduce((parent, child) => composePose(parent, child), {
		position: {
			x: 0,
			y: 0
		},
		rotation: 0,
		scale: {
			x: 1,
			y: 1
		}
	});
}
//#endregion
//#region src/scene/lifecycle.ts
var lifecycle_exports = /* @__PURE__ */ __exportAll({ diffSceneLifecycle: () => diffSceneLifecycle });
/**
* Scene lifecycle is set arithmetic over semantic identity.
*
* Given valid states S₀ and S₁ with identity sets E₀ and E₁:
*
*   born       = E₁ \ E₀
*   persisted  = E₀ ∩ E₁
*   terminated = E₀ \ E₁
*
* These three sets are pairwise disjoint and their union is E₀ ∪ E₁.
*
* Authority transfer, topology transfer, shape mutation and pose evolution do
* not imply semantic birth/death when EntityId persists. This distinction is
* what prevents an implementation handoff from masquerading as lifecycle.
*
* Ordering:
* - born/persisted follow the destination scene traversal order;
* - terminated follows the source scene traversal order.
*/
function diffSceneLifecycle(before, after) {
	assertSceneLaws(before);
	assertSceneLaws(after);
	const beforeIds = new Set(before.entities.keys());
	const afterIds = new Set(after.entities.keys());
	return {
		born: after.order.filter((id) => !beforeIds.has(id)),
		persisted: after.order.filter((id) => beforeIds.has(id)),
		terminated: before.order.filter((id) => !afterIds.has(id))
	};
}
//#endregion
//#region src/scene/query.ts
var query_exports = /* @__PURE__ */ __exportAll({
	queryEntityIds: () => queryEntityIds,
	queryRelations: () => queryRelations
});
/**
* Explicit finite-set query algebra.
*
* A query denotes a subset of the finite entity set E:
*
*   [[all]]          = E
*   [[ids(S)]]       = E ∩ S
*   [[and(q₁…qₙ)]]   = ⋂ᵢ [[qᵢ]]
*   [[or(q₁…qₙ)]]    = ⋃ᵢ [[qᵢ]]
*   [[not(q)]]       = E \ [[q]]
*
* Attribute and relation terms define additional subsets of E.
*
* The AST is data, not an arbitrary callback. It is therefore:
* - serializable;
* - inspectable;
* - replayable;
* - independent from renderer/provider code.
*
* Result order is always the scene traversal permutation π(E), never Map
* insertion order and never lexical sort. Query changes membership, not
* traversal semantics.
*/
function queryEntityIds(state, query) {
	const selected = evaluateEntityQuery(state, query);
	return state.order.filter((id) => selected.has(id));
}
/**
* Query the relation set R deterministically.
*
* Relations are returned in a canonical lexical order over:
*
*   (kind, from, to)
*
* Relation-array insertion order is not treated as semantic scene traversal.
*/
function queryRelations(state, query = {}) {
	const kinds = query.kinds ? new Set(query.kinds) : null;
	return state.relations.filter((relation) => (!kinds || kinds.has(relation.kind)) && (query.from === void 0 || relation.from === query.from) && (query.to === void 0 || relation.to === query.to)).map((relation) => ({ ...relation })).sort(compareRelation);
}
function evaluateEntityQuery(state, query) {
	const universe = new Set(state.entities.keys());
	switch (query.kind) {
		case "all": return universe;
		case "ids": return new Set(query.ids.filter((id) => state.entities.has(id)));
		case "role": {
			const roles = new Set(query.roles);
			return new Set([...state.entities.values()].filter((entity) => roles.has(entity.role)).map((entity) => entity.id));
		}
		case "visible": return new Set([...state.entities.values()].filter((entity) => entity.visible === query.value).map((entity) => entity.id));
		case "parent": return new Set([...state.entities.values()].filter((entity) => entity.parent === query.parent).map((entity) => entity.id));
		case "targeted": return new Set([...state.entities.keys()].filter((id) => state.targets.has(id) === query.value));
		case "related": return relationIncidenceSet(state, query);
		case "and": {
			if (query.terms.length === 0) return universe;
			let result = evaluateEntityQuery(state, query.terms[0]);
			for (const term of query.terms.slice(1)) result = intersection(result, evaluateEntityQuery(state, term));
			return result;
		}
		case "or": {
			let result = /* @__PURE__ */ new Set();
			for (const term of query.terms) result = union(result, evaluateEntityQuery(state, term));
			return result;
		}
		case "not": return difference(universe, evaluateEntityQuery(state, query.term));
	}
}
function relationIncidenceSet(state, query) {
	const relationKinds = query.relationKinds ? new Set(query.relationKinds) : null;
	const result = /* @__PURE__ */ new Set();
	for (const relation of state.relations) {
		if (relationKinds && !relationKinds.has(relation.kind)) continue;
		switch (query.direction) {
			case "outgoing":
				if (query.counterpart === void 0 || relation.to === query.counterpart) result.add(relation.from);
				break;
			case "incoming":
				if (query.counterpart === void 0 || relation.from === query.counterpart) result.add(relation.to);
				break;
			case "either": if (query.counterpart === void 0) {
				result.add(relation.from);
				result.add(relation.to);
			} else if (relation.from === query.counterpart) result.add(relation.to);
			else if (relation.to === query.counterpart) result.add(relation.from);
		}
	}
	return result;
}
function intersection(a, b) {
	return new Set([...a].filter((id) => b.has(id)));
}
function union(a, b) {
	return /* @__PURE__ */ new Set([...a, ...b]);
}
function difference(a, b) {
	return new Set([...a].filter((id) => !b.has(id)));
}
function compareRelation(a, b) {
	const kindOrder = a.kind.localeCompare(b.kind);
	if (kindOrder !== 0) return kindOrder;
	const fromOrder = a.from.localeCompare(b.from);
	return fromOrder !== 0 ? fromOrder : a.to.localeCompare(b.to);
}
//#endregion
//#region src/renderer/contract.ts
var contract_exports = /* @__PURE__ */ __exportAll({
	buildRendererFrame: () => buildRendererFrame,
	rendererSemanticDigest: () => rendererSemanticDigest,
	validateRendererResult: () => validateRendererResult
});
/**
* Renderer projection boundary.
*
* Scene truth enters as an immutable state snapshot.
* The renderer receives a detached, deeply frozen frame containing only facts
* needed for projection.
*
* A renderer does not receive:
* - SceneEngine mutation authority;
* - topology ownership authority;
* - clock stepping authority;
* - product/business state.
*
* Therefore:
*
*   scene truth -> RendererFrame -> renderer artifact
*
* is downstream-only.
*/
function buildRendererFrame(scene, options) {
	if (!Number.isInteger(options.sequence) || options.sequence < 0) throw new Error("Renderer frame sequence must be a non-negative integer");
	const accessibility = normalizeAccessibility(scene, options.accessibility);
	const entities = scene.order.map((entityId) => {
		const entity = scene.entities.get(entityId);
		if (!entity) throw new Error("Renderer frame order references missing entity: " + entityId);
		return {
			entityId,
			role: entity.role,
			visible: entity.visible,
			z: entity.z,
			worldPose: clonePose(worldPose(scene, entityId)),
			shape: cloneShape(entity.shape),
			accessibility: accessibility.get(entityId) ?? null
		};
	});
	return deepFreeze({
		schemaVersion: 1,
		sequence: options.sequence,
		sceneTime: scene.time,
		motionMode: options.motionMode,
		entities
	});
}
/**
* Validate that an adapter accounts for every frame identity exactly once.
*
* Every frame entity must be either:
* - emitted; or
* - explicitly omitted with a reason.
*
* No adapter may invent a semantic entity identity.
*/
function validateRendererResult(frame, result) {
	if (!result.adapterId) throw new Error("Renderer adapter identity must be non-empty");
	if (result.sequence !== frame.sequence) throw new Error("Renderer result sequence does not match frame");
	const frameIds = new Set(frame.entities.map((entity) => entity.entityId));
	const accounted = /* @__PURE__ */ new Set();
	for (const id of result.emittedEntityIds) {
		if (!frameIds.has(id)) throw new Error("Renderer invented semantic identity: " + id);
		if (accounted.has(id)) throw new Error("Renderer accounted for identity more than once: " + id);
		accounted.add(id);
	}
	for (const omission of result.omitted) {
		if (!frameIds.has(omission.entityId)) throw new Error("Renderer omitted invented semantic identity: " + omission.entityId);
		if (accounted.has(omission.entityId)) throw new Error("Renderer accounted for identity more than once: " + omission.entityId);
		accounted.add(omission.entityId);
	}
	if (accounted.size !== frameIds.size) throw new Error("Renderer identity partition does not cover the entire frame");
}
/**
* Digest the semantic render payload while intentionally excluding:
* - renderer observation sequence;
* - normal/reduced traversal mode.
*
* Those values can affect projection/traversal behavior but cannot redefine the
* semantic scene state being projected.
*/
function rendererSemanticDigest(frame) {
	return JSON.stringify({
		sceneTime: frame.sceneTime,
		entities: frame.entities
	});
}
function normalizeAccessibility(scene, inputs) {
	const result = /* @__PURE__ */ new Map();
	for (const input of inputs) {
		if (!scene.entities.has(input.entityId)) throw new Error("Renderer accessibility references unknown entity: " + input.entityId);
		if (result.has(input.entityId)) throw new Error("Renderer accessibility identity must be injective: " + input.entityId);
		if (!input.role) throw new Error("Renderer accessibility role must be non-empty");
		const normalized = {
			role: input.role,
			hidden: input.hidden ?? false
		};
		if (input.label !== void 0) normalized.label = input.label;
		result.set(input.entityId, normalized);
	}
	return result;
}
function clonePose(pose) {
	return {
		position: { ...pose.position },
		rotation: pose.rotation,
		scale: { ...pose.scale }
	};
}
function cloneShape(shape) {
	if (shape.kind === "rect") return { ...shape };
	return {
		kind: "polygon",
		closed: true,
		vertices: shape.vertices.map((point) => ({ ...point }))
	};
}
function deepFreeze(value) {
	if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
	Object.freeze(value);
	for (const child of Object.values(value)) deepFreeze(child);
	return value;
}
//#endregion
//#region src/renderer/delta.ts
var delta_exports = /* @__PURE__ */ __exportAll({
	applyRendererDelta: () => applyRendererDelta,
	diffRendererFrames: () => diffRendererFrames
});
function samePose(a, b) {
	return a.position.x === b.position.x && a.position.y === b.position.y && a.rotation === b.rotation && a.scale.x === b.scale.x && a.scale.y === b.scale.y;
}
function sameShape(a, b) {
	if (a.kind !== b.kind) return false;
	if (a.kind === "rect" && b.kind === "rect") return a.width === b.width && a.height === b.height && a.radius === b.radius;
	if (a.kind === "polygon" && b.kind === "polygon") return a.closed === b.closed && a.vertices.length === b.vertices.length && a.vertices.every((p, i) => p.x === b.vertices[i]?.x && p.y === b.vertices[i]?.y);
	return false;
}
function sameEntity(a, b) {
	const x = a.accessibility;
	const y = b.accessibility;
	return a.entityId === b.entityId && a.role === b.role && a.visible === b.visible && a.z === b.z && samePose(a.worldPose, b.worldPose) && sameShape(a.shape, b.shape) && (x === null ? y === null : y !== null && x.role === y.role && x.label === y.label && x.hidden === y.hidden);
}
function index(frame) {
	if (frame.schemaVersion !== 1) throw new Error("Unsupported renderer frame schema");
	const map = /* @__PURE__ */ new Map();
	for (const entity of frame.entities) {
		if (map.has(entity.entityId)) throw new Error("Duplicate semantic identity");
		map.set(entity.entityId, entity);
	}
	return map;
}
function diffRendererFrames(before, after) {
	if (!Number.isSafeInteger(before.sequence) || !Number.isSafeInteger(after.sequence) || after.sequence <= before.sequence) throw new Error("Renderer delta needs a strictly increasing sequence");
	const old = index(before);
	const next = index(after);
	const births = [];
	const updates = [];
	const deaths = [];
	for (const previousId of old.keys()) if (!next.has(previousId)) deaths.push(previousId);
	for (const entity of after.entities) {
		const oldEntity = old.get(entity.entityId);
		if (!oldEntity) births.push(entity);
		else if (!sameEntity(oldEntity, entity)) updates.push(entity);
	}
	return Object.freeze({
		schemaVersion: 1,
		fromSequence: before.sequence,
		toSequence: after.sequence,
		sceneTime: after.sceneTime,
		motionMode: after.motionMode,
		order: Object.freeze(after.entities.map((x) => x.entityId)),
		births: Object.freeze(births),
		updates: Object.freeze(updates),
		deaths: Object.freeze(deaths)
	});
}
/**
* Qualified locally only as pure replay. This MUST NOT be used as a
* renderer-to-semantic mutation ingress.
*/
function applyRendererDelta(previous, delta) {
	if (delta.schemaVersion !== 1 || previous.sequence !== delta.fromSequence || !Number.isSafeInteger(delta.toSequence) || delta.toSequence <= delta.fromSequence) throw new Error("Stale, reversed or invalid renderer delta");
	const entities = index(previous);
	const touched = /* @__PURE__ */ new Set();
	for (const id of delta.deaths) {
		if (!entities.has(id) || touched.has(id)) throw new Error("Unknown or duplicate delta death");
		touched.add(id);
		entities.delete(id);
	}
	for (const entity of delta.updates) {
		if (!entities.has(entity.entityId) || touched.has(entity.entityId)) throw new Error("Unknown, removed or duplicate delta update");
		touched.add(entity.entityId);
		entities.set(entity.entityId, entity);
	}
	for (const entity of delta.births) {
		if (entities.has(entity.entityId) || touched.has(entity.entityId)) throw new Error("Duplicate or existing delta birth");
		touched.add(entity.entityId);
		entities.set(entity.entityId, entity);
	}
	if (delta.order.length !== entities.size || new Set(delta.order).size !== entities.size || delta.order.some((id) => !entities.has(id))) throw new Error("Renderer delta identity partition does not match next frame");
	return Object.freeze({
		schemaVersion: 1,
		sequence: delta.toSequence,
		sceneTime: delta.sceneTime,
		motionMode: delta.motionMode,
		entities: Object.freeze(delta.order.map((id) => entities.get(id)))
	});
}
//#endregion
//#region src/renderer/continuity.ts
var continuity_exports = /* @__PURE__ */ __exportAll({ inspectRendererContinuity: () => inspectRendererContinuity });
/**
* Pure no-cutoff oracle.
*
* Let E(t) be semantic identity membership and H(t) the provider handle.
*
* For a continuous transition over interval I:
*
*   e ∈ E(t) for every t ∈ I
*   H_e(t) = constant != ∅
*
* and every provider projection must remain:
*
*   mounted ∧ visible ∧ renderable ∧ alpha > 0 ∧ finiteGeometry
*
* For explicit semantic termination at τ:
*
*   e ∈ E(t) for t < τ
*   e ∉ E(t) for t >= τ
*
* Once termination occurs, resurrection inside the same transition trace is
* illegal. A new semantic birth must be represented by a new lifecycle trace,
* not hidden inside the old one.
*
* The function only observes. It never repairs provider state.
*/
function inspectRendererContinuity(trace) {
	const violations = [];
	let born = false;
	let terminated = false;
	let stableHandle = null;
	let previousIndex = Number.NEGATIVE_INFINITY;
	let previousSceneTime = Number.NEGATIVE_INFINITY;
	for (const sample of trace.samples) {
		if (sample.index <= previousIndex) violations.push({
			law: "TRACE_INDEX_IS_STRICTLY_INCREASING",
			sampleIndex: sample.index,
			message: "Continuity sample indices must be strictly increasing"
		});
		if (sample.sceneTime < previousSceneTime) violations.push({
			law: "TRACE_SCENE_TIME_IS_MONOTONIC",
			sampleIndex: sample.index,
			message: "Continuity scene time must be monotonic"
		});
		previousIndex = sample.index;
		previousSceneTime = sample.sceneTime;
		const subject = sample.subject;
		if (!subject.semanticExists) {
			if (!born) {
				if (subject.handleId !== null || subject.mounted || subject.visible || subject.renderable || subject.alpha > 0) violations.push({
					law: "PROVIDER_ABSENT_BEFORE_SEMANTIC_BIRTH",
					sampleIndex: sample.index,
					message: "Provider projection exists before semantic identity birth"
				});
				continue;
			}
			if (trace.termination === "continuous") violations.push({
				law: "SEMANTIC_IDENTITY_PERSISTS_FOR_CONTINUOUS_TRANSITION",
				sampleIndex: sample.index,
				message: "Semantic identity disappeared during a transition declared continuous"
			});
			terminated = true;
			if (subject.handleId !== null || subject.mounted || subject.visible || subject.renderable || subject.alpha > 0) violations.push({
				law: "PROVIDER_DOES_NOT_OUTLIVE_SEMANTIC_TERMINATION",
				sampleIndex: sample.index,
				message: "Provider projection remained after semantic identity termination"
			});
			continue;
		}
		if (terminated) violations.push({
			law: "SEMANTIC_TERMINATION_IS_ONE_WAY",
			sampleIndex: sample.index,
			message: "Semantic identity reappeared after termination inside one lifecycle trace"
		});
		if (!born) {
			born = true;
			stableHandle = subject.handleId;
		}
		if (subject.handleId === null) violations.push({
			law: "PROVIDER_HANDLE_PRESENT_WHILE_SEMANTIC_IDENTITY_LIVES",
			sampleIndex: sample.index,
			message: "Semantic identity exists but has no provider projection handle"
		});
		else if (stableHandle !== null && subject.handleId !== stableHandle) violations.push({
			law: "HANDLE_STABLE_WHILE_SEMANTIC_IDENTITY_LIVES",
			sampleIndex: sample.index,
			message: "Provider handle changed while semantic identity remained alive"
		});
		if (!subject.mounted) violations.push({
			law: "PROVIDER_MOUNTED_WHILE_SEMANTIC_IDENTITY_LIVES",
			sampleIndex: sample.index,
			message: "Provider handle is detached while semantic identity remains alive"
		});
		if (!subject.visible) violations.push({
			law: "PROVIDER_VISIBLE_WHILE_SEMANTIC_IDENTITY_LIVES",
			sampleIndex: sample.index,
			message: "Provider handle is hidden while semantic identity remains alive"
		});
		if (!subject.renderable) violations.push({
			law: "PROVIDER_RENDERABLE_WHILE_SEMANTIC_IDENTITY_LIVES",
			sampleIndex: sample.index,
			message: "Provider handle is non-renderable while semantic identity remains alive"
		});
		if (!Number.isFinite(subject.alpha) || subject.alpha <= 0) violations.push({
			law: "PROVIDER_NONZERO_ALPHA_WHILE_SEMANTIC_IDENTITY_LIVES",
			sampleIndex: sample.index,
			message: "Provider alpha is zero/non-finite while semantic identity remains alive"
		});
		if (!subject.finiteGeometry) violations.push({
			law: "PROVIDER_GEOMETRY_FINITE",
			sampleIndex: sample.index,
			message: "Provider geometry is non-finite while semantic identity remains alive"
		});
	}
	return violations;
}
//#endregion
//#region src/dynamics/field.ts
var field_exports = /* @__PURE__ */ __exportAll({
	radialVector: () => radialVector,
	radialWeight: () => radialWeight,
	sumFields: () => sumFields
});
/**
* Continuous radial kernel.
*
* Let d = distance(p,c) / radius.
*
* We use:
*   k(d) = (1 - clamp(d,0,1))^falloff
*
* Properties:
*   k(0) = 1
*   k(d >= 1) = 0
*   k is continuous on [0,∞)
*
* Continuity matters more than the exact kernel family: if pointer motion is
* continuous, field influence should not create discontinuous card motion.
*/
function radialWeight(field, point) {
	if (field.radius <= 0) return 0;
	const normalized = clamp$1(distance(point, field.center) / field.radius, 0, 1);
	return Math.pow(1 - normalized, Math.max(.01, field.falloff));
}
/**
* Directional field vector.
*
* strength > 0 attracts toward the center.
* strength < 0 repels away from the center.
*/
function radialVector(field, point) {
	const delta = sub(field.center, point);
	const d = Math.hypot(delta.x, delta.y);
	if (d < 1e-6) return vec();
	return mul(mul(delta, 1 / d), field.strength * radialWeight(field, point));
}
/**
* Superposition:
*
*   F_total(p) = Σ Fi(p)
*
* This lets several cards, a pointer and an envelope boundary all contribute
* without introducing state-machine branches for every pairwise interaction.
*/
function sumFields(fields, point) {
	return fields.reduce((sum, field) => {
		const next = radialVector(field, point);
		return {
			x: sum.x + next.x,
			y: sum.y + next.y
		};
	}, vec());
}
//#endregion
//#region src/dynamics/clock.ts
var clock_exports = /* @__PURE__ */ __exportAll({ FixedStepClock: () => FixedStepClock });
/**
* Renderer-neutral fixed-step scheduler.
*
* Renderer cadence provides elapsed wall time.
* Scene integration advances only in fixed quanta:
*
*   dt = 1 / hz
*
* The accumulator is expressed in "step units":
*
*   phase += elapsedSeconds * hz
*
* Whole units become semantic simulation steps.
* The fractional remainder is preserved for the next observation.
*
* A long wall-clock pause may expose an arbitrarily large elapsed value.
* To prevent one renderer callback from injecting unbounded work:
*
*   executed = min(floor(phase), maxStepsPerAdvance)
*
* Excess whole steps are explicitly recorded as dropped time rather than
* silently replayed or hidden.
*
* This means:
* - normal renderer cadence cannot change fixed-step integration order;
* - one stalled callback cannot force unbounded catch-up;
* - dropped time is observable instead of being mistaken for scene time.
*/
var FixedStepClock = class {
	hz;
	stepSeconds;
	maxStepsPerAdvance;
	phase = 0;
	totalExecutedSteps = 0;
	totalDroppedSteps = 0;
	constructor(config) {
		if (!Number.isFinite(config.hz) || config.hz <= 0) throw new Error("FixedStepClock hz must be finite and > 0");
		if (!Number.isInteger(config.maxStepsPerAdvance) || config.maxStepsPerAdvance <= 0) throw new Error("FixedStepClock maxStepsPerAdvance must be a positive integer");
		this.hz = config.hz;
		this.stepSeconds = 1 / config.hz;
		this.maxStepsPerAdvance = config.maxStepsPerAdvance;
	}
	advance(engine, elapsedSeconds) {
		if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) throw new Error("FixedStepClock elapsed time must be finite and >= 0");
		this.phase += elapsedSeconds * this.hz;
		const availableWholeSteps = Math.floor(this.phase + 1e-9);
		const executedSteps = Math.min(availableWholeSteps, this.maxStepsPerAdvance);
		const droppedSteps = Math.max(0, availableWholeSteps - executedSteps);
		for (let index = 0; index < executedSteps; index += 1) engine.step(this.stepSeconds);
		this.phase -= availableWholeSteps;
		if (Math.abs(this.phase) < 1e-12) this.phase = 0;
		this.totalExecutedSteps += executedSteps;
		this.totalDroppedSteps += droppedSteps;
		return {
			executedSteps,
			droppedSteps,
			droppedSeconds: droppedSteps * this.stepSeconds,
			phase: this.phase
		};
	}
	observation() {
		return {
			hz: this.hz,
			stepSeconds: this.stepSeconds,
			maxStepsPerAdvance: this.maxStepsPerAdvance,
			phase: this.phase,
			totalExecutedSteps: this.totalExecutedSteps,
			totalDroppedSteps: this.totalDroppedSteps,
			totalDroppedSeconds: this.totalDroppedSteps * this.stepSeconds
		};
	}
};
//#endregion
//#region src/topology/matter.ts
var matter_exports = /* @__PURE__ */ __exportAll({
	MATTER_SIDES: () => MATTER_SIDES,
	MATTER_STEP: () => MATTER_STEP,
	assignContributors: () => assignContributors,
	cardSpan: () => cardSpan,
	cardTop: () => cardTop,
	checkMatter: () => checkMatter,
	closeProfile: () => closeProfile,
	combineSides: () => combineSides,
	contentInsets: () => contentInsets,
	depthAlong: () => depthAlong,
	holeField: () => holeField,
	holeHolds: () => holeHolds,
	insidePolygon: () => insidePolygon,
	openProfile: () => openProfile,
	pieceDepth: () => pieceDepth,
	pieceSpan: () => pieceSpan,
	regularize: () => regularize,
	sampleSide: () => sampleSide,
	selfIntersections: () => selfIntersections,
	sideProfile: () => sideProfile,
	sideProfileFromHeight: () => sideProfileFromHeight,
	solveMatter: () => solveMatter,
	solveSides: () => solveSides,
	traceHole: () => traceHole
});
/**
* The matter: a frame whose inner edge is cut by what touches it.
*
* Each side of the frame is one dimension: how deep the material runs at each
* point of that edge. A side is sampled from the boxes that rest against it
* (its contributors), then regularized by morphology: closed by the fillet,
* so valleys narrower than the fillet's disk fill in, then opened by the round,
* so peaks narrower than the round's disk lose their corners. The hole is the
* free space the four profiles leave; content lives in it.
*
* Donor: the gnu6.live shell prototype (`public/gnu6/shell/matter/`), receipt in
* `docs/provenance/donor-gnu6-live-shell-matter-cf2bc73.md`. The donor's
* regularity gate re-regularized with zero radii, which is the identity; here the
* gate re-applies the same radii.
*/
var MATTER_STEP = 1.5;
var PROBES = [
	-.5,
	-.25,
	0,
	.25,
	.5
];
var MATTER_SIDES = [
	"top",
	"right",
	"bottom",
	"left"
];
var isCard = (piece) => piece.kind === "card";
/** A rounded box's depth at u: `top` flat, its far corners rounded by `round`. */
function boxDepth(u0, u1, top, round, u) {
	const inside = Math.min(u - u0, u1 - u);
	if (inside < 0) return Number.NEGATIVE_INFINITY;
	const r = Math.max(0, Math.min(round, (u1 - u0) / 2, top));
	if (inside >= r) return top;
	return top - r + Math.sqrt(r * r - (r - inside) ** 2);
}
function cardGeometry(card, inflate) {
	const r = Math.min(card.r, card.a, card.b);
	const reach = r + inflate;
	const ia = card.a - r;
	const ib = card.b - r;
	const c = Math.cos(card.th);
	const s = Math.sin(card.th);
	const at = (x, y) => [card.u + x * c - y * s, card.v + x * s + y * c];
	return {
		reach,
		corners: [
			at(-ia, -ib),
			at(ia, -ib),
			at(ia, ib),
			at(-ia, ib)
		]
	};
}
/** The span [lo, hi] a card inflated by `inflate` covers along its side. */
function cardSpan(card, inflate) {
	const { reach, corners } = cardGeometry(card, inflate);
	const us = corners.map((p) => p[0]);
	return [Math.min(...us) - reach, Math.max(...us) + reach];
}
/**
* The top of a card inflated by `inflate` over u (the Minkowski sum of its inner
* rectangle and a disk of radius r + inflate), or −∞ where u misses it.
*/
function cardTop(card, inflate, u) {
	const { reach, corners } = cardGeometry(card, inflate);
	let top = Number.NEGATIVE_INFINITY;
	for (const [cx, cy] of corners) {
		const d = u - cx;
		if (Math.abs(d) <= reach) top = Math.max(top, cy + Math.sqrt(reach * reach - d * d));
	}
	for (let i = 0; i < 4; i += 1) {
		const [px, py] = corners[i];
		const [qx, qy] = corners[(i + 1) % 4];
		let nx = qy - py;
		let ny = -(qx - px);
		const length = Math.hypot(nx, ny);
		if (length < 1e-9) continue;
		nx /= length;
		ny /= length;
		if (nx * ((px + qx) / 2 - card.u) + ny * ((py + qy) / 2 - card.v) < 0) {
			nx = -nx;
			ny = -ny;
		}
		const ax = px + nx * reach;
		const ay = py + ny * reach;
		const bx = qx + nx * reach;
		const by = qy + ny * reach;
		if (Math.abs(bx - ax) < 1e-9 || u < Math.min(ax, bx) - 1e-9 || u > Math.max(ax, bx) + 1e-9) continue;
		top = Math.max(top, ay + (by - ay) * (u - ax) / (bx - ax));
	}
	return top;
}
/** Where a piece rests along its side. */
function pieceSpan(piece, margin) {
	return isCard(piece) ? cardSpan(piece, margin) : [piece.u0, piece.u1];
}
/** How deep a piece's matter runs at u (margin included), or −∞ where it is not. */
function pieceDepth(piece, margin, u) {
	if (isCard(piece)) return cardTop(piece, margin, u);
	if (u < piece.u0 || u > piece.u1) return Number.NEGATIVE_INFINITY;
	const top = margin + Math.max(0, piece.edge);
	return piece.round ? boxDepth(piece.u0, piece.u1, top, piece.round, u) : top;
}
var SPAN_SLACK = 1e-6;
var depthAt = (pieces, u, margin, bezel = margin) => {
	let depth = bezel;
	for (const { piece, lo, hi } of pieces) {
		if (u < lo || u > hi) continue;
		const value = pieceDepth(piece, margin, u);
		if (value > depth) depth = value;
	}
	return depth;
};
/**
* Sample one side. Five probes per cell keep the sampled profile at or outside
* the true one: a contributor's end between two samples is never missed.
*/
function sampleSide(contributors, span, margin, step = MATTER_STEP, bezel = margin) {
	const { u0, u1 } = span;
	const length = u1 - u0;
	if (!(length > 0)) throw new RangeError("a side needs a positive span");
	const cells = Math.max(1, Math.ceil(length / step));
	const pieces = contributors.map((piece) => {
		const [lo, hi] = pieceSpan(piece, margin);
		return {
			piece,
			lo: lo - SPAN_SLACK,
			hi: hi + SPAN_SLACK
		};
	});
	const points = new Array(cells + 1);
	for (let index = 0; index <= cells; index += 1) {
		const u = u0 + length * index / cells;
		let depth = 0;
		for (const probe of PROBES) depth = Math.max(depth, depthAt(pieces, u + probe, margin, bezel));
		points[index] = depth;
	}
	return {
		u0,
		u1,
		step: length / cells,
		points
	};
}
function morph(points, radius, step, sign) {
	const reach = Math.round(radius / step);
	if (reach < 1) return points.slice();
	const last = points.length - 1;
	return points.map((_, index) => {
		let best = sign > 0 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
		for (let other = Math.max(0, index - reach); other <= Math.min(last, index + reach); other += 1) {
			const distance = (other - index) * step;
			const lift = Math.sqrt(Math.max(0, radius * radius - distance * distance));
			const value = points[other] + sign * lift;
			best = sign > 0 ? Math.max(best, value) : Math.min(best, value);
		}
		return best;
	});
}
var closeProfile = (points, radius, step) => morph(morph(points, radius, step, 1), radius, step, -1);
var openProfile = (points, radius, step) => morph(morph(points, radius, step, -1), radius, step, 1);
/**
* Closing by the fillet, then opening by the round: the matter's own shape. A
* depth never runs backwards. MATTER-02: with `keepRaw`, never below the
* sampled side either (the opening may only shave sampling error off a piece
* that is already round at the round's radius).
*/
function regularize(points, { fillet, round, step, keepRaw = false }) {
	return openProfile(closeProfile(points, fillet, step), round, step).map((value, index) => Math.max(0, keepRaw ? Math.max(value, points[index]) : value));
}
function sideProfile(contributors, span, settings) {
	const sampled = sampleSide(contributors, span, settings.margin, MATTER_STEP, settings.bezel ?? settings.margin);
	return {
		...sampled,
		points: regularize(sampled.points, {
			...settings,
			step: sampled.step
		})
	};
}
/**
* A side sampled from a height function instead of boxes.
*
* A contributor that is not a rectangle — the Deck's inflated cards, a rounded
* block — is a height h(u), and the same laws apply: five probes per cell, then
* the fillet's closing and the round's opening on the sampled points. The
* result is kept at or above the raw profile: opening may only shave sampling
* error, never take the matter below what a contributor asked for, which is
* what keeps the margin true at every sample.
*/
function sideProfileFromHeight(height, span, settings) {
	const step = settings.step ?? 1.5;
	const length = span.u1 - span.u0;
	if (!(length > 0)) throw new RangeError("a side needs a positive span");
	const cells = Math.max(1, Math.ceil(length / step));
	const points = new Array(cells + 1);
	for (let index = 0; index <= cells; index += 1) {
		const u = span.u0 + index * step;
		let depth = 0;
		for (const probe of PROBES) depth = Math.max(depth, height(u + probe * step));
		points[index] = depth;
	}
	const regular = regularize(points, {
		...settings,
		step
	});
	return {
		u0: span.u0,
		u1: span.u0 + cells * step,
		step,
		points: regular.map((value, index) => Math.max(value, points[index]))
	};
}
/** Depth of a profile at u, linear between samples, clamped at the ends. */
function depthAlong(profile, u) {
	if (!profile || profile.points.length === 0) return 0;
	const last = profile.points.length - 1;
	const index = (u - profile.u0) / profile.step;
	const low = Math.max(0, Math.min(last, Math.floor(index)));
	const high = Math.min(last, low + 1);
	const t = Math.max(0, Math.min(1, index - low));
	return profile.points[low] * (1 - t) + profile.points[high] * t;
}
/**
* Which boxes hold which side. A box flush with two sides belongs to the one it
* is thinnest against; a box touching no side is content, not chrome.
*/
function assignContributors(width, height, boxes, tolerance = 1) {
	const bySide = {
		top: [],
		right: [],
		bottom: [],
		left: []
	};
	for (const box of boxes) {
		const candidates = [];
		if (box.minY <= tolerance) candidates.push(["top", box.maxY]);
		if (box.maxY >= height - tolerance) candidates.push(["bottom", height - box.minY]);
		if (box.minX <= tolerance) candidates.push(["left", box.maxX]);
		if (box.maxX >= width - tolerance) candidates.push(["right", width - box.minX]);
		if (candidates.length === 0) continue;
		candidates.sort((a, b) => a[1] - b[1]);
		const [side, edge] = candidates[0];
		const horizontal = side === "top" || side === "bottom";
		bySide[side].push({
			u0: horizontal ? box.minX : box.minY,
			u1: horizontal ? box.maxX : box.maxY,
			edge
		});
	}
	return bySide;
}
var spanOf = (side, width, height) => side === "top" || side === "bottom" ? width : height;
function solveSides(frame) {
	const sides = {};
	for (const side of MATTER_SIDES) sides[side] = sideProfile(frame.contributors[side], {
		u0: 0,
		u1: spanOf(side, frame.width, frame.height)
	}, frame.settings);
	return sides;
}
/**
* The hole, as a field: negative inside, positive in the matter, zero on the edge.
*
* Each side says how far its matter reaches at this point along it; the two
* sides that reach farthest meet in a rounded intersection of radius `radius`,
* so the frame's corners, and every place where two sides' chrome meet, are
* round by the same law. This is the shape of record: a polygon is one
* projection of it, a fragment shader evaluating it per pixel is another.
*/
function holeField(sides, width, height, radius, x, y) {
	return combineSides(depthAlong(sides.top, x) - y, y - (height - depthAlong(sides.bottom, x)), depthAlong(sides.left, y) - x, x - (width - depthAlong(sides.right, y)), radius);
}
/** The rounded intersection of the two sides reaching farthest; each argument is positive in its matter. */
function combineSides(top, bottom, left, right, radius) {
	let a = top;
	let b = bottom;
	if (b > a) {
		a = bottom;
		b = top;
	}
	if (left > a) {
		b = a;
		a = left;
	} else if (left > b) b = left;
	if (right > a) {
		b = a;
		a = right;
	} else if (right > b) b = right;
	const r = radius > 0 ? radius : 0;
	const qa = a + r;
	const qb = b + r;
	const pa = qa > 0 ? qa : 0;
	const pb = qb > 0 ? qb : 0;
	return Math.sqrt(pa * pa + pb * pb) + Math.min(qa, 0) - r;
}
/**
* Trace the zero set of the hole's field on a grid of `step`, by marching
* squares, into closed loops (counter-clockwise on screen, y down). Nodes deeper inside than
* every side's matter are known to be inside and are not evaluated.
*/
function traceHole(sides, width, height, radius, step = MATTER_STEP) {
	const nx = Math.max(1, Math.ceil(width / step));
	const ny = Math.max(1, Math.ceil(height / step));
	const sx = width / nx;
	const sy = height / ny;
	const deep = (side) => Math.max(0, ...sides[side].points) + radius + 2 * Math.max(sx, sy);
	const band = {
		top: deep("top"),
		bottom: deep("bottom"),
		left: deep("left"),
		right: deep("right")
	};
	const dTop = new Float64Array(nx + 1);
	const dBottom = new Float64Array(nx + 1);
	for (let i = 0; i <= nx; i += 1) {
		dTop[i] = depthAlong(sides.top, i * sx);
		dBottom[i] = height - depthAlong(sides.bottom, i * sx);
	}
	const dLeft = new Float64Array(ny + 1);
	const dRight = new Float64Array(ny + 1);
	for (let j = 0; j <= ny; j += 1) {
		dLeft[j] = depthAlong(sides.left, j * sy);
		dRight[j] = width - depthAlong(sides.right, j * sy);
	}
	const field = new Float64Array((nx + 1) * (ny + 1));
	for (let j = 0; j <= ny; j += 1) {
		const y = j * sy;
		const rowNear = y < band.top || y > height - band.bottom;
		const left = dLeft[j];
		const right = dRight[j];
		for (let i = 0; i <= nx; i += 1) {
			const x = i * sx;
			const index = j * (nx + 1) + i;
			if (!rowNear && x >= band.left && x <= width - band.right) {
				field[index] = -1;
				continue;
			}
			const value = combineSides(dTop[i] - y, y - dBottom[i], left - x, x - right, radius);
			field[index] = i === 0 || j === 0 || i === nx || j === ny ? Math.max(1e-6, value) : value;
		}
	}
	const at = (i, j) => field[j * (nx + 1) + i];
	const hEdge = (i, j) => 2 * (j * (nx + 1) + i);
	const vEdge = (i, j) => 2 * (j * (nx + 1) + i) + 1;
	const point = (edge) => {
		const node = Math.floor(edge / 2);
		const i = node % (nx + 1);
		const j = Math.floor(node / (nx + 1));
		const f0 = at(i, j);
		if (edge % 2 === 1) {
			const t = f0 / (f0 - at(i, j + 1));
			return {
				x: i * sx,
				y: (j + t) * sy
			};
		}
		return {
			x: (i + f0 / (f0 - at(i + 1, j))) * sx,
			y: j * sy
		};
	};
	const next = /* @__PURE__ */ new Map();
	const iLeft = Math.min(nx, Math.ceil(band.left / sx) + 1);
	const iRight = Math.max(0, Math.floor((width - band.right) / sx) - 1);
	for (let j = 0; j < ny; j += 1) {
		const rowNear = j * sy < band.top + sy || (j + 1) * sy > height - band.bottom - sy;
		for (let i = 0; i < nx; i += 1) {
			if (!rowNear && i === iLeft && iRight > iLeft) i = iRight;
			const a = at(i, j) < 0 ? 1 : 0;
			const b = at(i + 1, j) < 0 ? 1 : 0;
			const c = at(i + 1, j + 1) < 0 ? 1 : 0;
			const d = at(i, j + 1) < 0 ? 1 : 0;
			const code = a * 8 + b * 4 + c * 2 + d;
			if (code === 0 || code === 15) continue;
			const T = hEdge(i, j);
			const R = vEdge(i + 1, j);
			const B = hEdge(i, j + 1);
			const L = vEdge(i, j);
			const centre = (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) / 4 < 0;
			const link = (from, to) => next.set(from, to);
			switch (code) {
				case 8:
					link(L, T);
					break;
				case 4:
					link(T, R);
					break;
				case 2:
					link(R, B);
					break;
				case 1:
					link(B, L);
					break;
				case 12:
					link(L, R);
					break;
				case 6:
					link(T, B);
					break;
				case 3:
					link(R, L);
					break;
				case 9:
					link(B, T);
					break;
				case 14:
					link(L, B);
					break;
				case 13:
					link(B, R);
					break;
				case 11:
					link(R, T);
					break;
				case 7:
					link(T, L);
					break;
				case 10:
					if (centre) {
						link(L, B);
						link(R, T);
					} else {
						link(L, T);
						link(R, B);
					}
					break;
				case 5: if (centre) {
					link(T, L);
					link(B, R);
				} else {
					link(T, R);
					link(B, L);
				}
			}
		}
	}
	const loops = [];
	const seen = /* @__PURE__ */ new Set();
	for (const startEdge of next.keys()) {
		if (seen.has(startEdge)) continue;
		const loop = [];
		let edge = startEdge;
		while (edge !== void 0 && !seen.has(edge)) {
			seen.add(edge);
			loop.push(point(edge));
			edge = next.get(edge);
		}
		if (loop.length >= 3) loops.push(loop);
	}
	return loops;
}
var loopArea = (loop) => {
	let twice = 0;
	for (let i = 0; i < loop.length; i += 1) {
		const p = loop[i];
		const q = loop[(i + 1) % loop.length];
		twice += p.x * q.y - q.x * p.y;
	}
	return Math.abs(twice / 2);
};
/**
* The matter's shape: the four regularized sides, the hole (the largest free
* region), and the pockets — free space two chromes enclose near a corner,
* unreachable from the hole. Pockets are matter (operator decision 2026-12-11,
* QUESTLOG MATTER-01): nothing can be placed there, so content in a pocket
* escapes the hole, and a projection draws only the hole.
*/
function solveMatter(frame) {
	const sides = solveSides(frame);
	const loops = traceHole(sides, frame.width, frame.height, frame.radius).map((loop) => ({
		loop,
		area: loopArea(loop)
	})).sort((p, q) => q.area - p.area).map(({ loop }) => loop);
	return {
		sides,
		hole: loops[0] ?? [],
		pockets: loops.slice(1)
	};
}
/** Even-odd point in polygon: the hole is not convex, bounds are not enough. */
function insidePolygon(polygon, x, y) {
	let hit = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
		const a = polygon[i];
		const b = polygon[j];
		if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit;
	}
	return hit;
}
/** Does the hole hold the box, corners and centre, `pad` away? */
function holeHolds(hole, box, pad = 0) {
	return [
		[box.minX - pad, box.minY - pad],
		[box.maxX + pad, box.minY - pad],
		[box.minX - pad, box.maxY + pad],
		[box.maxX + pad, box.maxY + pad],
		[(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]
	].every(([x, y]) => insidePolygon(hole, x, y));
}
var segmentsCross = (a, b, c, d) => {
	const orient = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
	const o1 = orient(a, b, c);
	const o2 = orient(a, b, d);
	const o3 = orient(c, d, a);
	const o4 = orient(c, d, b);
	return o1 * o2 < 0 && o3 * o4 < 0;
};
/**
* Proper crossings only: shared vertices and collinear touching runs are not
* crossings. Segments are bucketed on a grid, so only neighbours are compared.
*/
function selfIntersections(polygon, limit = 1, cell = 8) {
	const n = polygon.length;
	if (n < 4) return 0;
	const buckets = /* @__PURE__ */ new Map();
	for (let i = 0; i < n; i += 1) {
		const a = polygon[i];
		const b = polygon[(i + 1) % n];
		const x0 = Math.floor(Math.min(a.x, b.x) / cell);
		const x1 = Math.floor(Math.max(a.x, b.x) / cell);
		const y0 = Math.floor(Math.min(a.y, b.y) / cell);
		const y1 = Math.floor(Math.max(a.y, b.y) / cell);
		for (let gx = x0; gx <= x1; gx += 1) for (let gy = y0; gy <= y1; gy += 1) {
			const key = `${gx},${gy}`;
			const list = buckets.get(key);
			if (list) list.push(i);
			else buckets.set(key, [i]);
		}
	}
	let found = 0;
	const tested = /* @__PURE__ */ new Set();
	for (const list of buckets.values()) for (let p = 0; p < list.length; p += 1) for (let q = p + 1; q < list.length; q += 1) {
		const i = Math.min(list[p], list[q]);
		const j = Math.max(list[p], list[q]);
		if (j - i < 2 || i === 0 && j === n - 1) continue;
		const pair = i * n + j;
		if (tested.has(pair)) continue;
		tested.add(pair);
		const a = polygon[i];
		const b = polygon[(i + 1) % n];
		const c = polygon[j];
		const d = polygon[(j + 1) % n];
		if (segmentsCross(a, b, c, d) && ++found >= limit) return found;
	}
	return found;
}
/**
* Check a solved matter against its frame. Laws, per side:
* - NON_FINITE_OR_NEGATIVE: a depth is a finite, non-negative number;
* - UNSTABLE: regularizing again with the same radii moves no sample by a step;
* - MISSED_CHROME: away from its rounded ends, a contributor keeps margin + edge (MATTER-02: a
*   card, a rounded box or a side that keeps its raw samples, its own depth at every sample);
* - PHANTOM_MATTER: farther than the fillet from every contributor, the side is the bare bezel;
* and for the whole: the hole lies on its field, does not cross itself, and holds the given content.
*/
function checkMatter(frame, shape, content = []) {
	const violations = [];
	const { margin, fillet, round } = frame.settings;
	for (const side of MATTER_SIDES) {
		const { points, step, u0 } = shape.sides[side];
		if (points.some((value) => !Number.isFinite(value) || value < 0)) violations.push({
			law: "NON_FINITE_OR_NEGATIVE",
			side,
			detail: "a depth is not a finite non-negative number"
		});
		const again = regularize(points, {
			fillet,
			round,
			step,
			keepRaw: frame.settings.keepRaw === true
		});
		const moved = points.reduce((worst, value, index) => Math.max(worst, Math.abs(value - again[index])), 0);
		if (moved >= step) violations.push({
			law: "UNSTABLE",
			side,
			detail: `moved ${moved.toFixed(2)} on a second pass`
		});
		const contributors = frame.contributors[side];
		const corner = Math.round(round / step);
		const keepRaw = frame.settings.keepRaw === true;
		for (const contributor of contributors) {
			if (isCard(contributor) || contributor.round || keepRaw) {
				const [lo, hi] = pieceSpan(contributor, margin);
				const skip = keepRaw ? 0 : corner;
				const from = Math.max(0, Math.ceil((lo - u0) / step) + skip);
				const to = Math.min(points.length - 1, Math.floor((hi - u0) / step) - skip);
				for (let index = from; index <= to; index += 1) {
					const u = u0 + index * step;
					const need = pieceDepth(contributor, margin, u);
					if (!Number.isFinite(need)) continue;
					const around = [u - step, u + step].map((x) => pieceDepth(contributor, margin, x));
					const slope = Math.max(0, ...around.filter(Number.isFinite).map((x) => Math.abs(x - need)));
					if (points[index] < need - step - slope) {
						violations.push({
							law: "MISSED_CHROME",
							side,
							detail: `at u=${u.toFixed(1)}: ${points[index].toFixed(2)} < ${need.toFixed(2)}`
						});
						break;
					}
				}
				continue;
			}
			const from = Math.ceil((contributor.u0 - u0) / step) + corner;
			const to = Math.floor((contributor.u1 - u0) / step) - corner;
			const floor = margin + Math.max(0, contributor.edge) - step;
			const indices = from <= to ? range(from, to) : [Math.round((contributor.u0 + contributor.u1) / 2 / step - u0 / step)];
			for (const raw of indices) {
				const index = Math.max(0, Math.min(points.length - 1, raw));
				if (points[index] < floor) {
					violations.push({
						law: "MISSED_CHROME",
						side,
						detail: `at u=${(u0 + index * step).toFixed(1)}: ${points[index].toFixed(2)} < ${floor.toFixed(2)}`
					});
					break;
				}
			}
		}
		const reach = fillet + 2 * step;
		const bezel = frame.settings.bezel ?? margin;
		const spans = contributors.map((c) => pieceSpan(c, margin));
		for (let index = 0; index < points.length; index += 1) {
			const u = u0 + index * step;
			if (spans.every(([lo, hi]) => u < lo - reach || u > hi + reach) && Math.abs(points[index] - bezel) > 1e-6) {
				violations.push({
					law: "PHANTOM_MATTER",
					side,
					detail: `at u=${u.toFixed(1)}: ${points[index].toFixed(2)} where only the bezel ${bezel} belongs`
				});
				break;
			}
		}
	}
	const field = (x, y) => holeField(shape.sides, frame.width, frame.height, frame.radius, x, y);
	const reach = MATTER_STEP * 1.01;
	const off = shape.hole.find((p) => {
		const values = [
			field(p.x, p.y),
			field(p.x - reach, p.y),
			field(p.x + reach, p.y),
			field(p.x, p.y - reach),
			field(p.x, p.y + reach)
		];
		return !(values.some((v) => v <= 1e-9) && values.some((v) => v >= -1e-9));
	});
	if (off) violations.push({
		law: "HOLE_OFF_FIELD",
		detail: `vertex ${off.x.toFixed(1)},${off.y.toFixed(1)} is off the field`
	});
	if (selfIntersections(shape.hole) > 0) violations.push({
		law: "HOLE_SELF_INTERSECTS",
		detail: "the hole crosses itself"
	});
	for (const box of content) if (!holeHolds(shape.hole, box)) violations.push({
		law: "CONTENT_ESCAPES",
		detail: `box ${box.minX},${box.minY}–${box.maxX},${box.maxY} leaves the hole`
	});
	return violations;
}
function range(from, to) {
	const out = [];
	for (let index = from; index <= to; index += 1) out.push(index);
	return out;
}
/**
* Where content may sit: a rectangle inside the hole, `pad` away from every
* side's deepest point. Where two sides meet, the hole's corner is round, so the
* rectangle also steps back by the part of the radius a square corner would cut:
* r·(1 − 1/√2). The traced polygon is within one step of the field (a sharp
* corner is cut across one cell), so the rectangle steps back by one more step.
*/
function contentInsets(shape, radius, pad = 0) {
	const corner = Math.max(0, radius) * (1 - Math.SQRT1_2);
	const out = {};
	for (const side of MATTER_SIDES) out[side] = Math.max(0, ...shape.sides[side].points) + pad + corner + MATTER_STEP;
	return out;
}
//#endregion
//#region src/topology/extrusion.ts
var extrusion_exports = /* @__PURE__ */ __exportAll({
	EXTRUSION_EPSILON: () => EXTRUSION_EPSILON,
	EXTRUSION_STAGE: () => EXTRUSION_STAGE,
	EXTRUSION_STYLES: () => EXTRUSION_STYLES,
	Extrusion: () => Extrusion,
	NECK_KEYS: () => NECK_KEYS,
	contentClip: () => contentClip,
	extrusionContributor: () => extrusionContributor
});
var EXTRUSION_STYLES = [
	"together",
	"depthFirst",
	"alongFirst"
];
var NECK_KEYS = {
	along: ["a", "b"],
	depth: "depth"
};
/** A staged group starts once the leading one has come this far, from 0 to 1. */
var EXTRUSION_STAGE = .6;
/** Every key lands within a quarter pixel, then exactly. */
var EXTRUSION_EPSILON = .25;
/** A target that moves less than this is the same target: it does not restart the staging. */
var SAME_TARGET = .25;
var copy = (keys, place) => {
	const out = {};
	for (const k of keys) out[k] = place[k];
	return out;
};
/**
* An extrusion over any keys: a surface with a neck at its source and a body
* farther along (an envelope) has four keys along the side and one depth.
*/
var Extrusion = class {
	keys;
	all;
	springs;
	src;
	dst;
	closing = false;
	from;
	constructor(src, dst, config, keys) {
		this.keys = keys ?? NECK_KEYS;
		this.all = [...this.keys.along, this.keys.depth];
		if (new Set(this.all).size !== this.all.length) throw new RangeError("an extrusion's keys are distinct");
		this.springs = {};
		for (const k of this.all) this.springs[k] = new AnalyticSpring(config, src[k], EXTRUSION_EPSILON);
		this.src = copy(this.all, src);
		this.dst = copy(this.all, dst);
		this.from = copy(this.all, src);
	}
	current() {
		const out = {};
		for (const k of this.all) out[k] = this.springs[k].value;
		return out;
	}
	velocity() {
		const out = {};
		for (const k of this.all) out[k] = this.springs[k].velocity;
		return out;
	}
	/** A new place to stand, a new footprint, or the way home: every key keeps its motion. */
	retarget(next) {
		const src = next.src ?? this.src;
		const dst = next.dst ?? this.dst;
		const closing = next.closing ?? this.closing;
		const goalBefore = this.closing ? this.src : this.dst;
		const goalAfter = closing ? src : dst;
		const turned = closing !== this.closing || this.all.some((k) => Math.abs(goalAfter[k] - goalBefore[k]) > SAME_TARGET);
		this.src = copy(this.all, src);
		this.dst = copy(this.all, dst);
		if (turned) this.from = this.current();
		this.closing = closing;
		return this;
	}
	/** Stand at a place at once, at rest: a surface that changes without moving (no glide). */
	jump(place) {
		for (const k of this.all) this.springs[k].snap(place[k]);
		this.from = copy(this.all, place);
		return this;
	}
	setConfig(config) {
		if (!validSpring(config)) throw new RangeError("a spring needs positive stiffness and mass");
		for (const k of this.all) this.springs[k].config = config;
		return this;
	}
	/** How far a group of keys has come from where it turned, toward `to`, from 0 to 1. */
	progress(keys, to) {
		let left = 0;
		let whole = 0;
		for (const k of keys) {
			left += Math.abs(this.springs[k].value - to[k]);
			whole += Math.abs(this.from[k] - to[k]);
		}
		return whole < .5 ? 1 : Math.max(0, Math.min(1, 1 - left / whole));
	}
	/** One frame: the targets by the style, then every spring by `dt` seconds. */
	step(dt, options = {}) {
		const style = options.style ?? "together";
		const reduced = options.reduced ?? false;
		const goal = this.closing ? this.src : this.dst;
		const home = this.closing ? this.dst : this.src;
		const { along, depth } = this.keys;
		const lead = style === "depthFirst" ? this.closing ? "along" : "depth" : style === "alongFirst" ? this.closing ? "depth" : "along" : null;
		let alongTo = goal;
		let depthTo = goal;
		if (lead === "depth" && this.progress([depth], goal) < .6) alongTo = home;
		if (lead === "along" && this.progress(along, goal) < .6) depthTo = home;
		for (const k of along) this.springs[k].aim(alongTo[k]);
		this.springs[depth].aim(depthTo[depth]);
		for (const k of this.all) this.springs[k].advance(dt, reduced);
		const settled = this.all.every((k) => this.springs[k].settled && this.springs[k].value === goal[k]);
		return {
			...this.current(),
			settled,
			grown: !this.closing && settled,
			gone: this.closing && settled
		};
	}
};
/** The extrusion as one more contributor of the matter, for the side it grows from. */
function extrusionContributor(place) {
	return {
		u0: Math.min(place.a, place.b),
		u1: Math.max(place.a, place.b),
		edge: Math.max(0, place.depth)
	};
}
/**
* The content's clip: the part of the content box (at its final place, or carried
* with the matter's edge) that lies inside the drawn matter, `pad` in from it.
* Carried, the content never passes below its own foot, the edge it comes out of.
*/
function contentClip(box, drawn, pad, carry) {
	const shift = carry ? drawn.depth - pad - box.top : 0;
	const top = box.top + shift;
	return {
		shift,
		a: Math.max(0, drawn.a + pad - box.a),
		b: Math.max(0, box.b - (drawn.b - pad)),
		top: Math.max(0, top - (drawn.depth - pad)),
		bottom: Math.max(0, -shift)
	};
}
//#endregion
//#region src/spatial/environment.ts
function containsAabb(outer, inner) {
	assertAabb(outer);
	assertAabb(inner);
	return inner.minX >= outer.minX && inner.minY >= outer.minY && inner.maxX <= outer.maxX && inner.maxY <= outer.maxY;
}
function intersectsAabb(a, b) {
	assertAabb(a);
	assertAabb(b);
	return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}
function containsPoint(bounds, point) {
	assertAabb(bounds);
	assertPoint(point);
	return point.x >= bounds.minX && point.x <= bounds.maxX && point.y >= bounds.minY && point.y <= bounds.maxY;
}
/**
* Occlusion is derived from explicit back-to-front ordering.
*
* For ordered occupants e0 ... en:
*
*   j > i and intersects(ej, ei) => ej occludes ei
*
* Invisible occupants contribute no occlusion relation.
*/
function computeOcclusion(backToFront) {
	const pairs = [];
	for (let backIndex = 0; backIndex < backToFront.length; backIndex += 1) {
		const back = backToFront[backIndex];
		if (!back.visible) continue;
		for (let frontIndex = backIndex + 1; frontIndex < backToFront.length; frontIndex += 1) {
			const front = backToFront[frontIndex];
			if (!front.visible) continue;
			if (!intersectsAabb(front.bounds, back.bounds)) continue;
			pairs.push({
				occluder: front.id,
				occluded: back.id
			});
		}
	}
	return pairs;
}
function assertPoint(point) {
	if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new Error("Point must be finite");
}
function assertAabb(bounds) {
	if (![
		bounds.minX,
		bounds.minY,
		bounds.maxX,
		bounds.maxY
	].every(Number.isFinite) || bounds.maxX < bounds.minX || bounds.maxY < bounds.minY) throw new Error("AABB must be finite and ordered");
}
//#endregion
//#region src/spatial/frame.ts
var frame_exports = /* @__PURE__ */ __exportAll({
	SpatialFrameGraph: () => SpatialFrameGraph,
	asFrameId: () => asFrameId,
	localToWorld: () => localToWorld,
	worldToLocal: () => worldToLocal
});
function asFrameId(value) {
	if (!value) throw new Error("Frame identity must be non-empty");
	return value;
}
/**
* A SpatialFrame is an affine coordinate chart over the same World.
*
* For local coordinates p = (u,v):
*
*   worldLike(p) = O + u·basisU + v·basisV
*
* The basis matrix is:
*
*        [ Ux  Vx ]
*   B =  [ Uy  Vy ]
*
* and is admissible iff:
*
*   det(B) = Ux·Vy - Uy·Vx != 0
*
* Non-zero determinant is the exact condition required for an inverse map.
* We intentionally do not force frames to be axis-aligned or orthonormal.
*/
var SpatialFrameGraph = class {
	frames = /* @__PURE__ */ new Map();
	snapshot() {
		return new Map(this.frames);
	}
	add(frame) {
		if (this.frames.has(frame.id)) throw new Error("Duplicate spatial frame identity: " + frame.id);
		assertInvertible(frame);
		if (frame.parent && !this.frames.has(frame.parent)) throw new Error("Missing parent spatial frame: " + frame.parent);
		this.frames.set(frame.id, cloneFrame(frame));
		this.assertAcyclic();
		return cloneFrame(frame);
	}
	reparent(id, parent) {
		return this.update(id, { parent });
	}
	/**
	* Transactionally mutate frame geometry while preserving frame identity.
	*
	* A frame is an addressable coordinate chart. Changing its origin/basis must
	* not require consumers to recreate that identity.
	*
	* Invalid updates are rolled back before becoming observable.
	*/
	update(id, patch) {
		const current = this.frames.get(id);
		if (!current) throw new Error("Unknown spatial frame: " + id);
		const next = {
			id,
			parent: patch.parent ?? current.parent,
			origin: patch.origin ? { ...patch.origin } : { ...current.origin },
			basisU: patch.basisU ? { ...patch.basisU } : { ...current.basisU },
			basisV: patch.basisV ? { ...patch.basisV } : { ...current.basisV }
		};
		if (next.parent && !this.frames.has(next.parent)) throw new Error("Missing parent spatial frame: " + next.parent);
		assertInvertible(next);
		this.frames.set(id, next);
		try {
			this.assertAcyclic();
		} catch (error) {
			this.frames.set(id, cloneFrame(current));
			throw error;
		}
		return cloneFrame(next);
	}
	assertAcyclic() {
		for (const id of this.frames.keys()) {
			const seen = /* @__PURE__ */ new Set();
			let cursor = id;
			while (cursor) {
				if (seen.has(cursor)) throw new Error("Spatial frame graph contains cycle at " + cursor);
				seen.add(cursor);
				cursor = this.frames.get(cursor)?.parent ?? null;
			}
		}
	}
};
function localToWorld(frames, frameId, point) {
	const frame = requireFrame(frames, frameId);
	const parentPoint = {
		x: frame.origin.x + frame.basisU.x * point.x + frame.basisV.x * point.y,
		y: frame.origin.y + frame.basisU.y * point.x + frame.basisV.y * point.y
	};
	return frame.parent ? localToWorld(frames, frame.parent, parentPoint) : parentPoint;
}
function worldToLocal(frames, frameId, point) {
	const frame = requireFrame(frames, frameId);
	const parentPoint = frame.parent ? worldToLocal(frames, frame.parent, point) : point;
	const dx = parentPoint.x - frame.origin.x;
	const dy = parentPoint.y - frame.origin.y;
	const determinant = frame.basisU.x * frame.basisV.y - frame.basisU.y * frame.basisV.x;
	return {
		x: (dx * frame.basisV.y - dy * frame.basisV.x) / determinant,
		y: (frame.basisU.x * dy - frame.basisU.y * dx) / determinant
	};
}
function requireFrame(frames, id) {
	const frame = frames.get(id);
	if (!frame) throw new Error("Unknown spatial frame: " + id);
	return frame;
}
function assertInvertible(frame) {
	const determinant = frame.basisU.x * frame.basisV.y - frame.basisU.y * frame.basisV.x;
	if (!Number.isFinite(determinant) || Math.abs(determinant) <= 1e-6) throw new Error("Spatial frame basis must be invertible: " + frame.id);
}
function cloneFrame(frame) {
	return {
		...frame,
		origin: { ...frame.origin },
		basisU: { ...frame.basisU },
		basisV: { ...frame.basisV }
	};
}
//#endregion
//#region src/topology/contour.ts
var contour_exports = /* @__PURE__ */ __exportAll({
	alignCyclicContours: () => alignCyclicContours,
	ensureClockwise: () => ensureClockwise,
	interpolateContours: () => interpolateContours,
	prepareShapeMorph: () => prepareShapeMorph,
	resampleClosedContour: () => resampleClosedContour,
	roundedRectContour: () => roundedRectContour,
	shapeToContour: () => shapeToContour,
	signedArea: () => signedArea
});
/**
* Signed polygon area:
*
*   A = 1/2 Σ (xi yi+1 - xi+1 yi)
*
* sign(A) encodes winding. We normalize winding before correspondence because
* clockwise and counter-clockwise cycles describe opposite traversals of the
* same geometric boundary.
*/
function signedArea(vertices) {
	let twiceArea = 0;
	for (let i = 0; i < vertices.length; i += 1) {
		const a = vertices[i];
		const b = vertices[(i + 1) % vertices.length];
		twiceArea += a.x * b.y - b.x * a.y;
	}
	return twiceArea / 2;
}
function ensureClockwise(vertices) {
	if (vertices.length < 3) return [...vertices];
	return signedArea(vertices) > 0 ? [...vertices].reverse() : [...vertices];
}
/**
* Arc-length resampling.
*
* A closed contour C is treated as a periodic map:
*
*   C : [0,L) → R²
*
* We sample N equally spaced arc-length parameters:
*
*   sk = kL/N
*
* This converts arbitrary source/target vertex counts into equal-cardinality
* cycles without inventing product semantics.
*/
function resampleClosedContour(vertices, sampleCount) {
	if (sampleCount < 3) throw new Error("Closed contour requires at least 3 samples");
	if (vertices.length < 3) throw new Error("Closed contour requires at least 3 vertices");
	const points = ensureClockwise(vertices);
	const segments = points.map((point, index) => {
		const next = points[(index + 1) % points.length];
		return {
			from: point,
			to: next,
			length: distance(point, next)
		};
	});
	const perimeter = segments.reduce((sum, segment) => sum + segment.length, 0);
	if (perimeter <= 1e-6) throw new Error("Closed contour perimeter must be positive");
	const samples = [];
	let segmentIndex = 0;
	let segmentStartDistance = 0;
	for (let k = 0; k < sampleCount; k += 1) {
		const targetDistance = k * perimeter / sampleCount;
		while (segmentIndex < segments.length - 1 && segmentStartDistance + segments[segmentIndex].length < targetDistance) {
			segmentStartDistance += segments[segmentIndex].length;
			segmentIndex += 1;
		}
		const segment = segments[segmentIndex];
		const localDistance = targetDistance - segmentStartDistance;
		const t = segment.length <= 1e-6 ? 0 : localDistance / segment.length;
		samples.push(add(segment.from, mul(sub(segment.to, segment.from), t)));
	}
	return samples;
}
/**
* Cyclic correspondence problem.
*
* After equal-cardinality resampling, source and target still have no canonical
* index zero. We choose the cyclic shift j minimizing total squared distance:
*
*   j* = argmin_j Σi ||source[i] - target[(i+j) mod N]||²
*
* This is O(N²), intentionally simple and deterministic. N is expected to be
* small for UI contours. A faster solver is not justified until profiling says
* topology matching is a bottleneck.
*/
function alignCyclicContours(source, target) {
	if (source.length !== target.length) throw new Error("Contour cardinalities must match before alignment");
	let bestShift = 0;
	let bestCost = Number.POSITIVE_INFINITY;
	for (let shift = 0; shift < target.length; shift += 1) {
		let cost = 0;
		for (let i = 0; i < source.length; i += 1) {
			const a = source[i];
			const b = target[(i + shift) % target.length];
			const dx = a.x - b.x;
			const dy = a.y - b.y;
			cost += dx * dx + dy * dy;
		}
		if (cost < bestCost) {
			bestCost = cost;
			bestShift = shift;
		}
	}
	return target.map((_, index) => target[(index + bestShift) % target.length]);
}
/**
* Linear contour interpolation after topological normalization.
*
* For corresponding points ai, bi:
*
*   pi(t) = (1-t) ai + t bi,  t ∈ [0,1]
*
* The interpolation is geometric, not semantic. The semantic decision that a
* window may morph into a card belongs to a higher adapter; this kernel merely
* guarantees a continuous path once two shapes are declared corresponding.
*/
function interpolateContours(source, target, progress) {
	if (source.length !== target.length) throw new Error("Contour cardinalities must match for interpolation");
	const t = Math.min(1, Math.max(0, progress));
	return source.map((point, index) => {
		const next = target[index];
		return {
			x: point.x + (next.x - point.x) * t,
			y: point.y + (next.y - point.y) * t
		};
	});
}
/**
* Rounded rectangle to closed contour.
*
* Each corner contributes arcSamples points, so:
*
*   |V| = 4 * arcSamples
*
* Radius is clamped to the half-extent to preserve a simple boundary.
*/
function roundedRectContour(shape, arcSamples = 6) {
	const count = Math.max(2, Math.floor(arcSamples));
	const halfW = shape.width / 2;
	const halfH = shape.height / 2;
	const radius = Math.min(Math.max(0, shape.radius), halfW, halfH);
	const centers = [
		{
			x: halfW - radius,
			y: halfH - radius,
			start: 0
		},
		{
			x: -halfW + radius,
			y: halfH - radius,
			start: Math.PI / 2
		},
		{
			x: -halfW + radius,
			y: -halfH + radius,
			start: Math.PI
		},
		{
			x: halfW - radius,
			y: -halfH + radius,
			start: 3 * Math.PI / 2
		}
	];
	const vertices = [];
	for (const corner of centers) for (let i = 0; i < count; i += 1) {
		const angle = corner.start + i / (count - 1) * (Math.PI / 2);
		vertices.push({
			x: corner.x + Math.cos(angle) * radius,
			y: corner.y + Math.sin(angle) * radius
		});
	}
	return {
		kind: "polygon",
		vertices: ensureClockwise(vertices),
		closed: true
	};
}
function shapeToContour(shape, sampleCount = 32) {
	return {
		kind: "polygon",
		vertices: resampleClosedContour(shape.kind === "polygon" ? shape.vertices : roundedRectContour(shape).vertices, sampleCount),
		closed: true
	};
}
/**
* Full shape morph normalization:
*
*   normalize : Shape × Shape → (V,V)
*
* where both returned cycles have equal cardinality, equal winding and a
* minimum-distance cyclic correspondence.
*/
function prepareShapeMorph(source, target, sampleCount = 32) {
	const a = shapeToContour(source, sampleCount);
	const b = shapeToContour(target, sampleCount);
	return {
		source: a,
		target: {
			kind: "polygon",
			vertices: alignCyclicContours(a.vertices, b.vertices),
			closed: true
		}
	};
}
//#endregion
//#region src/topology/deformation.ts
var deformation_exports = /* @__PURE__ */ __exportAll({
	contourBounds: () => contourBounds,
	contourIntersectsAabb: () => contourIntersectsAabb,
	createDeformableContourTrack: () => createDeformableContourTrack,
	currentDeformableShape: () => currentDeformableShape,
	deformContourByFields: () => deformContourByFields,
	deformableContourSettled: () => deformableContourSettled,
	inspectContourEnvironment: () => inspectContourEnvironment,
	retargetDeformableContour: () => retargetDeformableContour,
	stepDeformableContour: () => stepDeformableContour,
	transformContourToWorld: () => transformContourToWorld
});
/**
* Deformable contour dynamics.
*
* A shape is no longer represented only by a scalar morph progress.
* Each contour node carries its own state:
*
*   node_i = (position_i, velocity_i)
*
* and converges toward a corresponding target vertex under the same damped
* spring law used elsewhere in the engine.
*
* This gives retargeting a real dynamic state to preserve.
*/
function createDeformableContourTrack(subjectId, source, target, spring, sampleCount = 48) {
	const sourceContour = shapeToContour(source, sampleCount);
	const targetContour = shapeToContour(target, sampleCount);
	const alignedTarget = alignCyclicContours(sourceContour.vertices, targetContour.vertices);
	return {
		subjectId,
		nodes: sourceContour.vertices.map((position) => ({
			position: { ...position },
			velocity: {
				x: 0,
				y: 0
			}
		})),
		target: {
			kind: "polygon",
			closed: true,
			vertices: alignedTarget.map((point) => ({ ...point }))
		},
		spring: { ...spring }
	};
}
/**
* Retargeting preserves live node position and velocity.
*
* Let X(t) be the current node state and Y be a new target contour.
* Retarget changes only the target correspondence:
*
*   (X(t), X'(t), Y_old) -> (X(t), X'(t), Y_new)
*
* No node is recreated and no velocity is reset.
*/
function retargetDeformableContour(track, target) {
	const alignedTarget = alignCyclicContours(track.nodes.map((node) => node.position), shapeToContour(target, track.nodes.length).vertices);
	return {
		...track,
		nodes: track.nodes.map((node) => ({
			position: { ...node.position },
			velocity: { ...node.velocity }
		})),
		target: {
			kind: "polygon",
			closed: true,
			vertices: alignedTarget.map((point) => ({ ...point }))
		}
	};
}
function stepDeformableContour(track, dtSeconds) {
	const dt = Math.min(1 / 15, Math.max(0, dtSeconds));
	if (dt === 0) return track;
	const nodes = track.nodes.map((node, index) => {
		const target = track.target.vertices[index];
		if (!target) throw new Error("Deformable contour target cardinality mismatch");
		const x = integrateScalar(node.position.x, node.velocity.x, target.x, dt, track.spring.stiffness, track.spring.damping, track.spring.mass);
		const y = integrateScalar(node.position.y, node.velocity.y, target.y, dt, track.spring.stiffness, track.spring.damping, track.spring.mass);
		return {
			position: {
				x: x.position,
				y: y.position
			},
			velocity: {
				x: x.velocity,
				y: y.velocity
			}
		};
	});
	return {
		...track,
		nodes
	};
}
function currentDeformableShape(track) {
	return {
		kind: "polygon",
		closed: true,
		vertices: track.nodes.map((node) => ({ ...node.position }))
	};
}
function deformContourByFields(contour, fields) {
	return {
		kind: "polygon",
		closed: true,
		vertices: contour.vertices.map((point) => {
			const influence = sumFields(fields, point);
			return {
				x: point.x + influence.x,
				y: point.y + influence.y
			};
		})
	};
}
function deformableContourSettled(track, positionEpsilon = .001, velocityEpsilon = .001) {
	return track.nodes.every((node, index) => {
		const target = track.target.vertices[index];
		if (!target) return false;
		return Math.hypot(node.position.x - target.x, node.position.y - target.y) <= positionEpsilon && Math.hypot(node.velocity.x, node.velocity.y) <= velocityEpsilon;
	});
}
/**
* Project a local contour into World coordinates through the full frame chain.
*
* Topology remains local; environment truth is evaluated in World space.
*/
function transformContourToWorld(contour, frames, frameId) {
	return {
		kind: "polygon",
		closed: true,
		vertices: contour.vertices.map((point) => localToWorld(frames, frameId, point))
	};
}
function contourBounds(contour) {
	if (contour.vertices.length < 3) throw new Error("Contour bounds require at least 3 vertices");
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	for (const point of contour.vertices) {
		if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new Error("Contour vertices must be finite");
		minX = Math.min(minX, point.x);
		minY = Math.min(minY, point.y);
		maxX = Math.max(maxX, point.x);
		maxY = Math.max(maxY, point.y);
	}
	return {
		minX,
		minY,
		maxX,
		maxY
	};
}
function inspectContourEnvironment(contour, environment, within, avoid) {
	const withinRegion = environment.getRegion(within);
	if (!withinRegion) throw new Error("Unknown contour region: " + within);
	if (withinRegion.kind === "exclusion") throw new Error("Contour containing region cannot be exclusion");
	const contained = contour.vertices.every((point) => containsPoint(withinRegion.bounds, point));
	const collisions = (avoid ?? environment.observation().regions.filter((region) => region.kind === "exclusion").map((region) => region.id)).filter((id) => {
		const region = environment.getRegion(id);
		if (!region) throw new Error("Unknown contour exclusion region: " + id);
		if (region.kind !== "exclusion") throw new Error("Contour avoided region is not exclusion: " + id);
		return contourIntersectsAabb(contour, region.bounds);
	}).sort((a, b) => a.localeCompare(b));
	return {
		contained,
		collisions,
		admissible: contained && collisions.length === 0
	};
}
/**
* Exact polygon-vs-AABB intersection for simple closed contours.
*
* Intersection exists if any of these hold:
* - a contour vertex lies inside the AABB;
* - an AABB corner lies inside the polygon;
* - a contour edge intersects an AABB edge.
*/
function contourIntersectsAabb(contour, bounds) {
	if (contour.vertices.some((point) => containsPoint(bounds, point))) return true;
	const corners = [
		{
			x: bounds.minX,
			y: bounds.minY
		},
		{
			x: bounds.maxX,
			y: bounds.minY
		},
		{
			x: bounds.maxX,
			y: bounds.maxY
		},
		{
			x: bounds.minX,
			y: bounds.maxY
		}
	];
	if (corners.some((corner) => pointInPolygon(corner, contour.vertices))) return true;
	const boxEdges = corners.map((corner, index) => [corner, corners[(index + 1) % corners.length]]);
	for (let index = 0; index < contour.vertices.length; index += 1) {
		const a = contour.vertices[index];
		const b = contour.vertices[(index + 1) % contour.vertices.length];
		for (const [c, d] of boxEdges) if (segmentsIntersect(a, b, c, d)) return true;
	}
	return false;
}
function pointInPolygon(point, vertices) {
	let inside = false;
	for (let i = 0, previous = vertices.length - 1; i < vertices.length; previous = i, i += 1) {
		const a = vertices[i];
		const b = vertices[previous];
		if (pointOnSegment(point, a, b)) return true;
		if (a.y > point.y !== b.y > point.y && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
	}
	return inside;
}
function segmentsIntersect(a, b, c, d) {
	const o1 = orientation(a, b, c);
	const o2 = orientation(a, b, d);
	const o3 = orientation(c, d, a);
	const o4 = orientation(c, d, b);
	if (o1 !== o2 && o3 !== o4) return true;
	if (o1 === 0 && pointOnSegment(c, a, b)) return true;
	if (o2 === 0 && pointOnSegment(d, a, b)) return true;
	if (o3 === 0 && pointOnSegment(a, c, d)) return true;
	if (o4 === 0 && pointOnSegment(b, c, d)) return true;
	return false;
}
function orientation(a, b, c) {
	const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
	if (Math.abs(cross) <= 1e-9) return 0;
	return cross > 0 ? 1 : -1;
}
function pointOnSegment(point, a, b) {
	if (orientation(a, b, point) !== 0) return false;
	return point.x >= Math.min(a.x, b.x) - 1e-9 && point.x <= Math.max(a.x, b.x) + 1e-9 && point.y >= Math.min(a.y, b.y) - 1e-9 && point.y <= Math.max(a.y, b.y) + 1e-9;
}
//#endregion
//#region src/topology/morph.ts
var morph_exports = /* @__PURE__ */ __exportAll({
	createShapeMorphTrack: () => createShapeMorphTrack,
	currentShape: () => currentShape,
	shapeMorphSettled: () => shapeMorphSettled,
	stepShapeMorph: () => stepShapeMorph
});
/**
* Create a topology-normalized shape track.
*
* The relation is:
*
*   M : subject × sourceShape × targetShape → track
*
* subject identity is independent of representation. One surface representation
* may therefore become another while the same subject boundary moves through
* shape space.
*/
function createShapeMorphTrack(subjectId, source, target, spring, sampleCount = 48) {
	const prepared = prepareShapeMorph(source, target, sampleCount);
	return {
		subjectId,
		source: prepared.source,
		target: prepared.target,
		progress: 0,
		velocity: 0,
		spring
	};
}
/**
* Progress itself is spring-driven:
*
*   m p'' + c p' + k(p - 1) = 0
*
* Shape is then C(p), where C is the normalized contour interpolation.
*
* This separation is useful:
* - physics decides *when* progress moves;
* - topology decides *what geometry* progress means.
*/
function stepShapeMorph(track, dtSeconds) {
	const dt = Math.min(1 / 15, Math.max(0, dtSeconds));
	if (dt === 0) return track;
	const next = integrateScalar(track.progress, track.velocity, 1, dt, track.spring.stiffness, track.spring.damping, track.spring.mass);
	return {
		...track,
		progress: next.position,
		velocity: next.velocity
	};
}
function currentShape(track) {
	return {
		kind: "polygon",
		closed: true,
		vertices: interpolateContours(track.source.vertices, track.target.vertices, track.progress)
	};
}
function shapeMorphSettled(track, positionEpsilon = .001, velocityEpsilon = .001) {
	return Math.abs(1 - track.progress) <= positionEpsilon && Math.abs(track.velocity) <= velocityEpsilon;
}
//#endregion
//#region src/deck/deck.ts
var deck_exports = /* @__PURE__ */ __exportAll({
	applyDeckFocusField: () => applyDeckFocusField,
	applyDeckPointerField: () => applyDeckPointerField,
	assertPermutation: () => assertPermutation,
	deckOcclusionPairs: () => deckOcclusionPairs,
	deckPoseTargets: () => deckPoseTargets,
	insertDeckCard: () => insertDeckCard,
	layoutCardSpread: () => layoutCardSpread,
	layoutCardStack: () => layoutCardStack,
	layoutTarotFan: () => layoutTarotFan,
	planDeckOrderTransition: () => planDeckOrderTransition,
	previewDeckOrder: () => previewDeckOrder,
	projectDeckCentersToWorld: () => projectDeckCentersToWorld,
	removeDeckCard: () => removeDeckCard,
	tiltFromVelocity: () => tiltFromVelocity,
	transferDeckCard: () => transferDeckCard
});
/**
* A deck order is a permutation, never a multiset.
*
* For card set C:
*
*   order ∈ Sym(C)
*
* Reordering changes π, not C.
*/
function assertPermutation(ids) {
	if (new Set(ids).size !== ids.length) throw new Error("Deck order must be injective");
}
/**
* Tarot fan baseline.
*
* Let n = |C| and i be card index.
* Normalize index around zero:
*
*   u(i) = i - (n - 1)/2
*
* Then:
*
*   x(i) = cx + u(i) * overlap
*   y(i) = cy + fanDepth * |u(i)| / max(1,(n-1)/2)
*   θ(i) = fanAngle * u(i) / max(1,(n-1)/2)
*
* Consequences:
*   x(center-k) and x(center+k) are symmetric around cx
*   rotations have opposite sign
*   edge cards sit deeper than center cards
*
* This gives the minimum useful "hand of cards" topology without encoding
* any consumer-specific styling.
*/
function layoutTarotFan(ids, spec) {
	assertPermutation(ids);
	const middle = (ids.length - 1) / 2;
	const denominator = Math.max(1, middle);
	return ids.map((id, index) => {
		const offset = index - middle;
		const normalized = offset / denominator;
		return {
			id,
			index,
			z: index,
			influence: 0,
			pose: {
				position: {
					x: spec.center.x + offset * spec.overlap,
					y: spec.center.y + spec.fanDepth * Math.abs(normalized)
				},
				rotation: spec.fanAngle * normalized,
				scale: {
					x: 1,
					y: 1
				}
			}
		};
	});
}
/**
* Ordered stack topology.
*
* Index order remains semantic order:
*
*   z(i) = i
*
* The last card is visually highest. Lower cards may be slightly reduced in
* scale so depth can be expressed without changing identity or order.
*/
function layoutCardStack(ids, spec) {
	assertPermutation(ids);
	return ids.map((id, index) => {
		const depthFromTop = ids.length - 1 - index;
		const scale = Math.max(.05, 1 - spec.scaleStep * depthFromTop);
		return {
			id,
			index,
			z: index,
			influence: 0,
			pose: {
				position: {
					x: spec.origin.x + spec.offset.x * index,
					y: spec.origin.y + spec.offset.y * index
				},
				rotation: spec.rotationStep * index,
				scale: {
					x: scale,
					y: scale
				}
			}
		};
	});
}
/**
* Linear spread topology.
*
* Unlike a fan, spread has zero intrinsic rotation and no depth curvature.
* The topology is therefore a distinct solver, not fan(angle=0) by accident.
*/
function layoutCardSpread(ids, spec) {
	assertPermutation(ids);
	const middle = (ids.length - 1) / 2;
	return ids.map((id, index) => ({
		id,
		index,
		z: index,
		influence: 0,
		pose: {
			position: {
				x: spec.center.x + (index - middle) * spec.gap,
				y: spec.center.y
			},
			rotation: 0,
			scale: {
				x: 1,
				y: 1
			}
		}
	}));
}
/**
* Continuous pointer influence over a card hand.
*
* For each card center xi and pointer xp:
*
*   d = |xi - xp| / radius
*   w = exp(-falloff * d²)
*
* Then:
*
*   scale = 1 + (hoverScale - 1) w
*   lift  = normalize(liftDirection) * hoverLift * w
*
* Neighbor yield uses the signed tangent distance to the pointer:
*
*   yield = sign(xi - xp) * neighborYield * w
*
* There is no hovered/not-hovered branch. The field is continuous, so a
* continuous pointer path yields continuous target poses.
*/
function applyDeckPointerField(poses, pointer, spec) {
	if (!pointer) return poses.map((pose) => ({
		...pose,
		influence: 0
	}));
	return applyDeckInfluenceField(poses, pointer, spec);
}
/**
* Focus is a semantic identity relation, not a pointer state.
*
* The same continuous influence field can therefore be centered on a focused
* card even when no pointer observation exists.
*/
function applyDeckFocusField(poses, focusId, spec) {
	if (!focusId) return poses.map((pose) => ({
		...pose,
		influence: 0
	}));
	const focused = poses.find((pose) => pose.id === focusId);
	if (!focused) throw new Error("Focused deck identity is not present: " + focusId);
	return applyDeckInfluenceField(poses, focused.pose.position, spec);
}
function applyDeckInfluenceField(poses, center, spec) {
	const radius = Math.max(1, spec.hoverRadius);
	const liftDirection = normalizeDirection(spec.liftDirection);
	return poses.map((card) => {
		const dx = card.pose.position.x - center.x;
		const dy = card.pose.position.y - center.y;
		const normalizedDistance = Math.hypot(dx, dy) / radius;
		const influence = Math.exp(-Math.max(.01, spec.neighborFalloff) * normalizedDistance * normalizedDistance);
		const yieldX = Math.sign(dx) * spec.neighborYield * influence;
		const lift = spec.hoverLift * influence;
		const scale = 1 + (spec.hoverScale - 1) * influence;
		return {
			...card,
			influence,
			pose: {
				...card.pose,
				position: {
					x: card.pose.position.x + yieldX + liftDirection.x * lift,
					y: card.pose.position.y + liftDirection.y * lift
				},
				scale: {
					x: scale,
					y: scale
				}
			}
		};
	});
}
/**
* Reorder preview with hysteresis.
*
* Static slot centers define an ordered partition of the tangent axis.
* The dragged card crosses a slot boundary only after passing hysteresis h.
*
* This prevents:
*   x ≈ boundary
* from creating order A,B,A,B... under pointer noise.
*/
function previewDeckOrder(order, dragId, dragX, slotCenters, previousIndex, hysteresis = 12) {
	assertPermutation(order);
	const staticIds = order.filter((id) => id !== dragId);
	if (slotCenters.length !== staticIds.length) throw new Error("Slot center cardinality must equal static card cardinality");
	let index = previousIndex ?? 0;
	if (previousIndex === null) {
		index = 0;
		for (let i = 0; i < slotCenters.length; i += 1) if (dragX >= slotCenters[i]) index = i + 1;
	} else {
		index = clamp$1(index, 0, staticIds.length);
		while (index > 0 && dragX < (slotCenters[index - 1] ?? Number.NEGATIVE_INFINITY) - hysteresis) index -= 1;
		while (index < staticIds.length && dragX > (slotCenters[index] ?? Number.POSITIVE_INFINITY) + hysteresis) index += 1;
	}
	const next = [...staticIds];
	next.splice(index, 0, dragId);
	return {
		order: next,
		index
	};
}
function deckOcclusionPairs(poses, extent) {
	if (!Number.isFinite(extent.width) || !Number.isFinite(extent.height) || extent.width <= 0 || extent.height <= 0) throw new Error("Card extent must be finite and positive");
	return computeOcclusion([...poses].sort((a, b) => {
		if (a.z !== b.z) return a.z - b.z;
		return a.index - b.index;
	}).map((card) => ({
		id: card.id,
		bounds: cardPoseAabb(card.pose, extent),
		visible: true
	})));
}
/**
* Insert/remove/transfer operate on deck order only.
*
* They preserve semantic card identities and leave motion to the dynamics
* layer, which can animate the before/after pose targets without recreating
* surviving subjects.
*/
function insertDeckCard(order, id, index) {
	assertPermutation(order);
	if (order.includes(id)) throw new Error("Deck already contains identity: " + id);
	assertDeckIndex(index, order.length, true);
	const next = [...order];
	next.splice(index, 0, id);
	return next;
}
function removeDeckCard(order, id) {
	assertPermutation(order);
	const index = order.indexOf(id);
	if (index < 0) throw new Error("Deck does not contain identity: " + id);
	const next = [...order];
	next.splice(index, 1);
	return next;
}
function planDeckOrderTransition(before, after) {
	assertPermutation(before);
	assertPermutation(after);
	const beforeIndex = new Map(before.map((id, index) => [id, index]));
	const afterIndex = new Map(after.map((id, index) => [id, index]));
	return {
		entering: after.filter((id) => !beforeIndex.has(id)),
		leaving: before.filter((id) => !afterIndex.has(id)),
		moved: after.filter((id) => beforeIndex.has(id)).map((id) => ({
			id,
			fromIndex: beforeIndex.get(id),
			toIndex: afterIndex.get(id)
		})).filter((move) => move.fromIndex !== move.toIndex)
	};
}
function transferDeckCard(source, destination, id, destinationIndex) {
	assertPermutation(source);
	assertPermutation(destination);
	const sourceIndex = source.indexOf(id);
	if (sourceIndex < 0) throw new Error("Source deck does not contain identity: " + id);
	if (destination.includes(id)) throw new Error("Destination deck already contains identity: " + id);
	return {
		source: removeDeckCard(source, id),
		destination: insertDeckCard(destination, id, destinationIndex),
		subjectId: id,
		sourceIndex,
		destinationIndex
	};
}
function tiltFromVelocity(velocity, spec) {
	if (!Number.isFinite(spec.gain) || !Number.isFinite(spec.maxTilt) || spec.gain < 0 || spec.maxTilt < 0) throw new Error("Velocity tilt parameters must be finite and non-negative");
	return clamp$1(velocity.x * spec.gain, -spec.maxTilt, spec.maxTilt);
}
/**
* Project deck centers through a SpatialFrame without pretending Pose2 can
* encode arbitrary affine reflection/shear.
*
* Position becomes World-space. Rotation and scale remain local to the deck
* frame and must be composed by a renderer/affine adapter that understands the
* full frame transform.
*/
function projectDeckCentersToWorld(poses, frames, frameId) {
	return poses.map((card) => ({
		...card,
		pose: {
			...card.pose,
			position: localToWorld(frames, frameId, card.pose.position)
		}
	}));
}
function cardPoseAabb(pose, extent) {
	const width = extent.width * pose.scale.x;
	const height = extent.height * pose.scale.y;
	const cos = Math.cos(pose.rotation);
	const sin = Math.sin(pose.rotation);
	const halfX = Math.abs(cos) * (width / 2) + Math.abs(sin) * (height / 2);
	const halfY = Math.abs(sin) * (width / 2) + Math.abs(cos) * (height / 2);
	return {
		minX: pose.position.x - halfX,
		minY: pose.position.y - halfY,
		maxX: pose.position.x + halfX,
		maxY: pose.position.y + halfY
	};
}
function normalizeDirection(direction) {
	if (!Number.isFinite(direction.x) || !Number.isFinite(direction.y)) throw new Error("Deck lift direction must be finite");
	const length = Math.hypot(direction.x, direction.y);
	if (length <= 1e-9) throw new Error("Deck lift direction must be non-zero");
	return {
		x: direction.x / length,
		y: direction.y / length
	};
}
function assertDeckIndex(index, length, allowEnd) {
	const max = allowEnd ? length : Math.max(0, length - 1);
	if (!Number.isInteger(index) || index < 0 || index > max) throw new Error("Deck index out of bounds");
}
/**
* Convert static deck topology output into SceneEngine dynamic targets.
*
* Deck topology answers:
*   "where should this identity be?"
*
* Scene dynamics answers:
*   "how does the same identity continuously approach that pose?"
*
* This boundary is what lets insertion/removal reflow move surviving cards
* without teleporting them or giving the deck solver its own animation clock.
*/
function deckPoseTargets(poses, spring) {
	return poses.map((card) => ({
		entityId: card.id,
		pose: {
			position: { ...card.pose.position },
			rotation: card.pose.rotation,
			scale: { ...card.pose.scale }
		},
		spring: { ...spring }
	}));
}
//#endregion
//#region src/spatial/constraints.ts
var constraints_exports = /* @__PURE__ */ __exportAll({
	asConstraintId: () => asConstraintId,
	solveSpatialConstraints: () => solveSpatialConstraints
});
/**
* Explicit constraint solver.
*
* Let C be the declared finite set of constraints.
*
* Solver completeness law:
*
*   |evaluations| = |C|
*
* and every constraint identity appears exactly once in evaluations.
*
* This prevents "best effort" solving from silently discarding a constraint.
*
* Positional and containment constraints reduce to intersections of admissible
* top-left intervals:
*
*   X = intersection_i Xi
*   Y = intersection_i Yi
*
* If X or Y is empty, the contradiction is explicit and the responsible
* constraint identities are reported.
*
* Exclusion regions generate candidate boundaries. The nearest candidate is
* selected by squared displacement from the desired position with deterministic
* y/x tie-breaking.
*
* Peer-overlap and topology-admissibility constraints are policy gates. They
* evaluate the resolved geometric candidate but do not invent hidden movement.
*/
function solveSpatialConstraints(input) {
	assertRectInput(input.desired);
	assertConstraintSet(input.constraints);
	const conflicts = detectStaticConflicts(input.constraints, input.environment, input.desired);
	if (conflicts.length > 0) return rejectedByConflicts(input, conflicts);
	const extent = resolveExtent(input.desired, input.constraints);
	const desiredAfterExtent = {
		x: input.desired.x,
		y: input.desired.y,
		width: extent.width,
		height: extent.height
	};
	const admissible = resolvePositionDomain(desiredAfterExtent, input.constraints, input.environment);
	if (admissible.conflicts.length > 0) return rejectedByConflicts(input, admissible.conflicts);
	const candidate = findNearestCandidate(desiredAfterExtent, admissible, resolveAvoidRegions(input.constraints, input.environment).map((item) => item.bounds));
	if (!candidate) {
		const evaluations = input.constraints.map((constraint) => ({
			id: constraint.id,
			ownerId: constraint.ownerId,
			kind: constraint.kind,
			status: "violated",
			reason: "no-admissible-candidate"
		}));
		return {
			status: "rejected",
			desired: { ...input.desired },
			rect: null,
			evaluations,
			conflicts: []
		};
	}
	const evaluations = input.constraints.map((constraint) => evaluateConstraint(constraint, input, desiredAfterExtent, candidate));
	if (evaluations.some((evaluation) => evaluation.status === "violated")) return {
		status: "rejected",
		desired: { ...input.desired },
		rect: null,
		evaluations,
		conflicts: []
	};
	return {
		status: evaluations.some((evaluation) => evaluation.status === "adjusted") ? "adjusted" : "admissible",
		desired: { ...input.desired },
		rect: candidate,
		evaluations,
		conflicts: []
	};
}
function asConstraintId(value) {
	if (!value) throw new Error("Constraint identity must be non-empty");
	return value;
}
function detectStaticConflicts(constraints, environment, desired) {
	const conflicts = [];
	const extentConstraints = constraints.filter((constraint) => constraint.kind === "extent-range");
	const minWidth = maxDefined(extentConstraints.map((constraint) => constraint.minWidth), 0);
	const maxWidth = minDefined(extentConstraints.map((constraint) => constraint.maxWidth), Number.POSITIVE_INFINITY);
	const minHeight = maxDefined(extentConstraints.map((constraint) => constraint.minHeight), 0);
	const maxHeight = minDefined(extentConstraints.map((constraint) => constraint.maxHeight), Number.POSITIVE_INFINITY);
	if (minWidth > maxWidth) conflicts.push({
		constraintIds: extentConstraints.filter((constraint) => constraint.minWidth !== void 0 || constraint.maxWidth !== void 0).map((constraint) => constraint.id),
		reason: "incompatible-width-range"
	});
	if (minHeight > maxHeight) conflicts.push({
		constraintIds: extentConstraints.filter((constraint) => constraint.minHeight !== void 0 || constraint.maxHeight !== void 0).map((constraint) => constraint.id),
		reason: "incompatible-height-range"
	});
	for (const constraint of constraints) switch (constraint.kind) {
		case "within-region":
			if (inputRegion(environment, constraint.regionId).kind === "exclusion") throw new Error("within-region cannot reference exclusion: " + constraint.regionId);
			break;
		case "avoid-region":
			if (inputRegion(environment, constraint.regionId).kind !== "exclusion") throw new Error("avoid-region must reference exclusion: " + constraint.regionId);
			break;
		case "overlap-policy":
			if (!Number.isFinite(constraint.maxSubjectOverlapRatio) || constraint.maxSubjectOverlapRatio < 0 || constraint.maxSubjectOverlapRatio > 1) throw new Error("Overlap ratio must be finite in [0,1]");
			break;
		case "topology-admissibility": if (!constraint.factId) throw new Error("Topology admissibility fact identity must be non-empty");
	}
	if (conflicts.length === 0) {
		const extent = resolveExtent(desired, constraints);
		conflicts.push(...resolvePositionDomain({
			...desired,
			width: extent.width,
			height: extent.height
		}, constraints, environment).conflicts);
	}
	return uniqueConflicts(conflicts);
}
function resolveExtent(desired, constraints) {
	const extents = constraints.filter((constraint) => constraint.kind === "extent-range");
	const minWidth = maxDefined(extents.map((constraint) => constraint.minWidth), 1e-9);
	const maxWidth = minDefined(extents.map((constraint) => constraint.maxWidth), Number.POSITIVE_INFINITY);
	const minHeight = maxDefined(extents.map((constraint) => constraint.minHeight), 1e-9);
	const maxHeight = minDefined(extents.map((constraint) => constraint.maxHeight), Number.POSITIVE_INFINITY);
	return {
		width: clamp(desired.width, minWidth, maxWidth),
		height: clamp(desired.height, minHeight, maxHeight)
	};
}
function resolvePositionDomain(subject, constraints, environment) {
	let minX = Number.NEGATIVE_INFINITY;
	let maxX = Number.POSITIVE_INFINITY;
	let minY = Number.NEGATIVE_INFINITY;
	let maxY = Number.POSITIVE_INFINITY;
	const xConstraints = [];
	const yConstraints = [];
	for (const constraint of constraints) {
		if (constraint.kind === "position-range") {
			if (constraint.minX !== void 0 || constraint.maxX !== void 0) xConstraints.push(constraint.id);
			if (constraint.minY !== void 0 || constraint.maxY !== void 0) yConstraints.push(constraint.id);
			if (constraint.minX !== void 0) minX = Math.max(minX, constraint.minX);
			if (constraint.maxX !== void 0) maxX = Math.min(maxX, constraint.maxX);
			if (constraint.minY !== void 0) minY = Math.max(minY, constraint.minY);
			if (constraint.maxY !== void 0) maxY = Math.min(maxY, constraint.maxY);
		}
		if (constraint.kind === "within-region") {
			const region = inputRegion(environment, constraint.regionId);
			xConstraints.push(constraint.id);
			yConstraints.push(constraint.id);
			minX = Math.max(minX, region.bounds.minX);
			maxX = Math.min(maxX, region.bounds.maxX - subject.width);
			minY = Math.max(minY, region.bounds.minY);
			maxY = Math.min(maxY, region.bounds.maxY - subject.height);
		}
	}
	const conflicts = [];
	if (minX > maxX) conflicts.push({
		constraintIds: uniqueIds(xConstraints),
		reason: "incompatible-position-x-range"
	});
	if (minY > maxY) conflicts.push({
		constraintIds: uniqueIds(yConstraints),
		reason: "incompatible-position-y-range"
	});
	return {
		minX,
		maxX,
		minY,
		maxY,
		conflicts
	};
}
function resolveAvoidRegions(constraints, environment) {
	return constraints.filter((constraint) => constraint.kind === "avoid-region").map((constraint) => inputRegion(environment, constraint.regionId)).sort((a, b) => a.id.localeCompare(b.id));
}
function findNearestCandidate(desired, domain, obstacles) {
	const preferredX = clampFinite(desired.x, domain.minX, domain.maxX);
	const preferredY = clampFinite(desired.y, domain.minY, domain.maxY);
	const xCandidates = /* @__PURE__ */ new Set([preferredX]);
	const yCandidates = /* @__PURE__ */ new Set([preferredY]);
	addFinite(xCandidates, domain.minX);
	addFinite(xCandidates, domain.maxX);
	addFinite(yCandidates, domain.minY);
	addFinite(yCandidates, domain.maxY);
	for (const obstacle of obstacles) {
		addFinite(xCandidates, obstacle.minX - desired.width);
		addFinite(xCandidates, obstacle.maxX);
		addFinite(yCandidates, obstacle.minY - desired.height);
		addFinite(yCandidates, obstacle.maxY);
	}
	const candidates = [];
	for (const x of xCandidates) for (const y of yCandidates) {
		if (x < domain.minX || x > domain.maxX) continue;
		if (y < domain.minY || y > domain.maxY) continue;
		const rect = placement(x, y, desired.width, desired.height);
		if (obstacles.some((obstacle) => intersectsAabb(rect.bounds, obstacle))) continue;
		candidates.push(rect);
	}
	candidates.sort((a, b) => {
		const da = squaredDistance(a.x, a.y, desired.x, desired.y);
		const db = squaredDistance(b.x, b.y, desired.x, desired.y);
		if (da !== db) return da - db;
		if (a.y !== b.y) return a.y - b.y;
		return a.x - b.x;
	});
	return candidates[0] ?? null;
}
function evaluateConstraint(constraint, input, preEnvironment, candidate) {
	switch (constraint.kind) {
		case "position-range": {
			const desiredSatisfied = positionRangeSatisfied(input.desired, constraint);
			const finalSatisfied = positionRangeSatisfied(candidate, constraint);
			return makeEvaluation(constraint, finalSatisfied ? desiredSatisfied ? "satisfied" : "adjusted" : "violated", finalSatisfied ? desiredSatisfied ? "position-within-range" : "position-clamped" : "position-range-violated");
		}
		case "extent-range": {
			const desiredSatisfied = extentRangeSatisfied(input.desired, constraint);
			const finalSatisfied = extentRangeSatisfied(candidate, constraint);
			return makeEvaluation(constraint, finalSatisfied ? desiredSatisfied ? "satisfied" : "adjusted" : "violated", finalSatisfied ? desiredSatisfied ? "extent-within-range" : "extent-clamped" : "extent-range-violated");
		}
		case "within-region": {
			const region = inputRegion(input.environment, constraint.regionId);
			const pre = placement(preEnvironment.x, preEnvironment.y, preEnvironment.width, preEnvironment.height);
			const before = containsAabb(region.bounds, pre.bounds);
			const after = containsAabb(region.bounds, candidate.bounds);
			return makeEvaluation(constraint, after ? before ? "satisfied" : "adjusted" : "violated", after ? before ? "inside-region" : "moved-inside-region" : "outside-region");
		}
		case "avoid-region": {
			const region = inputRegion(input.environment, constraint.regionId);
			const before = intersectsAabb(placement(preEnvironment.x, preEnvironment.y, preEnvironment.width, preEnvironment.height).bounds, region.bounds);
			const after = intersectsAabb(candidate.bounds, region.bounds);
			return makeEvaluation(constraint, after ? "violated" : before ? "adjusted" : "satisfied", after ? "intersects-exclusion-region" : before ? "moved-outside-exclusion" : "outside-exclusion-region");
		}
		case "overlap-policy": {
			const peer = input.peers.get(constraint.peerId);
			if (!peer) return makeEvaluation(constraint, "violated", "peer-unavailable");
			const satisfied = subjectOverlapRatio(candidate, peer) <= constraint.maxSubjectOverlapRatio + 1e-12;
			return makeEvaluation(constraint, satisfied ? "satisfied" : "violated", satisfied ? "peer-overlap-within-policy" : "peer-overlap-ratio-exceeded");
		}
		case "topology-admissibility": {
			const observed = input.topologyFacts.get(constraint.factId);
			if (observed === void 0) return makeEvaluation(constraint, "violated", "topology-fact-unavailable");
			const satisfied = observed === constraint.expected;
			return makeEvaluation(constraint, satisfied ? "satisfied" : "violated", satisfied ? "topology-admissibility-matched" : "topology-admissibility-mismatch");
		}
	}
}
function rejectedByConflicts(input, conflicts) {
	const conflictIds = new Set(conflicts.flatMap((conflict) => conflict.constraintIds));
	const evaluations = input.constraints.map((constraint) => ({
		id: constraint.id,
		ownerId: constraint.ownerId,
		kind: constraint.kind,
		status: conflictIds.has(constraint.id) ? "conflict" : "blocked",
		reason: conflictIds.has(constraint.id) ? conflicts.find((conflict) => conflict.constraintIds.includes(constraint.id)).reason : "blocked-by-constraint-conflict"
	}));
	return {
		status: "rejected",
		desired: { ...input.desired },
		rect: null,
		evaluations,
		conflicts
	};
}
function makeEvaluation(constraint, status, reason) {
	return {
		id: constraint.id,
		ownerId: constraint.ownerId,
		kind: constraint.kind,
		status,
		reason
	};
}
function assertConstraintSet(constraints) {
	const ids = /* @__PURE__ */ new Set();
	for (const constraint of constraints) {
		if (ids.has(constraint.id)) throw new Error("Spatial constraint identities must be injective");
		ids.add(constraint.id);
		if (!constraint.ownerId) throw new Error("Spatial constraint owner must be non-empty");
		switch (constraint.kind) {
			case "position-range":
				assertOptionalFinite(constraint.minX, constraint.maxX, constraint.minY, constraint.maxY);
				break;
			case "extent-range":
				assertOptionalFinite(constraint.minWidth, constraint.maxWidth, constraint.minHeight, constraint.maxHeight);
				for (const value of [
					constraint.minWidth,
					constraint.maxWidth,
					constraint.minHeight,
					constraint.maxHeight
				]) if (value !== void 0 && value <= 0) throw new Error("Extent constraints must be positive");
		}
	}
}
function positionRangeSatisfied(rect, constraint) {
	return (constraint.minX === void 0 || rect.x >= constraint.minX) && (constraint.maxX === void 0 || rect.x <= constraint.maxX) && (constraint.minY === void 0 || rect.y >= constraint.minY) && (constraint.maxY === void 0 || rect.y <= constraint.maxY);
}
function extentRangeSatisfied(rect, constraint) {
	return (constraint.minWidth === void 0 || rect.width >= constraint.minWidth) && (constraint.maxWidth === void 0 || rect.width <= constraint.maxWidth) && (constraint.minHeight === void 0 || rect.height >= constraint.minHeight) && (constraint.maxHeight === void 0 || rect.height <= constraint.maxHeight);
}
function subjectOverlapRatio(subject, peer) {
	const peerRect = placement(peer.x, peer.y, peer.width, peer.height);
	const width = Math.max(0, Math.min(subject.bounds.maxX, peerRect.bounds.maxX) - Math.max(subject.bounds.minX, peerRect.bounds.minX));
	const height = Math.max(0, Math.min(subject.bounds.maxY, peerRect.bounds.maxY) - Math.max(subject.bounds.minY, peerRect.bounds.minY));
	const subjectArea = subject.width * subject.height;
	return subjectArea <= 0 ? 0 : width * height / subjectArea;
}
function placement(x, y, width, height) {
	return {
		x,
		y,
		width,
		height,
		bounds: {
			minX: x,
			minY: y,
			maxX: x + width,
			maxY: y + height
		}
	};
}
function inputRegion(environment, id) {
	const region = environment.getRegion(id);
	if (!region) throw new Error("Unknown constraint region: " + id);
	return region;
}
function assertRectInput(rect) {
	if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) throw new Error("Constraint subject must be finite with positive extent");
}
function assertOptionalFinite(...values) {
	for (const value of values) if (value !== void 0 && !Number.isFinite(value)) throw new Error("Constraint bounds must be finite when present");
}
function maxDefined(values, fallback) {
	const defined = values.filter((value) => value !== void 0);
	return defined.length > 0 ? Math.max(...defined) : fallback;
}
function minDefined(values, fallback) {
	const defined = values.filter((value) => value !== void 0);
	return defined.length > 0 ? Math.min(...defined) : fallback;
}
function clamp(value, min, max) {
	return Math.min(Math.max(value, min), max);
}
function clampFinite(value, min, max) {
	let next = value;
	if (Number.isFinite(min)) next = Math.max(next, min);
	if (Number.isFinite(max)) next = Math.min(next, max);
	return next;
}
function addFinite(target, value) {
	if (Number.isFinite(value)) target.add(value);
}
function squaredDistance(ax, ay, bx, by) {
	const dx = ax - bx;
	const dy = ay - by;
	return dx * dx + dy * dy;
}
function uniqueIds(ids) {
	return [...new Set(ids)];
}
function uniqueConflicts(conflicts) {
	const seen = /* @__PURE__ */ new Set();
	const result = [];
	for (const conflict of conflicts) {
		const key = conflict.reason + "\0" + conflict.constraintIds.join("\0");
		if (seen.has(key)) continue;
		seen.add(key);
		result.push(conflict);
	}
	return result;
}
//#endregion
export { types_exports as algebra, clock_exports as clock, constraints_exports as constraints, continuity_exports as continuity, contour_exports as contour, deck_exports as deck, deformation_exports as deformation, delta_exports as delta, field_exports as dynamics, extrusion_exports as extrusion, hierarchy_exports as hierarchy, laws_exports as laws, lifecycle_exports as lifecycle, math_exports as math, morph_exports as morph, query_exports as query, contract_exports as renderer, engine_exports as scene, frame_exports as spatial, spring_analytic_exports as spring, matter_exports as topology };

//# sourceMappingURL=in-gnu6.js.map