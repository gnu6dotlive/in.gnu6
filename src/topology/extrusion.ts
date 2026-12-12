import { AnalyticSpring, type SpringConfig, validSpring } from "../dynamics/spring-analytic";
import type { MatterContributor } from "./matter";

/**
 * The extrusion of a surface out of where it comes from.
 *
 * A surface (a panel, a sheet, a menu) is matter that grows out of its source:
 * its neck starts at the source's footprint along the side and widens, its
 * depth starts at the matter's edge and rises, each on its own analytic spring.
 * A new target (the surface moves to another source, or grows) keeps every
 * key's motion; closing aims every key back at the footprint, and the surface
 * is gone only once it has come back whole. Content is never faded: the matter
 * carries it or uncovers it (`contentClip`).
 *
 * Styles: `together` moves the neck and the depth at once; `depthFirst` raises
 * the depth at the source's width, then widens the neck; `alongFirst` widens the
 * neck along the edge, then raises the depth. Closing runs the style backwards.
 *
 * An extrusion is one more contributor of the matter (`extrusionContributor`):
 * the matter engine draws it, the oracle checks it.
 *
 * Donor: the decklab prototype (`decklabv3/src/render/extrude.js`), receipt in
 * `docs/provenance/donor-decklab-extrusion-20261211.md`.
 */

export type ExtrusionStyle = "together" | "depthFirst" | "alongFirst";
export const EXTRUSION_STYLES: readonly ExtrusionStyle[] = ["together", "depthFirst", "alongFirst"];

/** A place along one side: the neck spans [a, b], the depth runs into the frame. */
export interface ExtrusionPlace {
  a: number;
  b: number;
  depth: number;
}

export interface ExtrusionFrame extends ExtrusionPlace {
  settled: boolean;
  /** Opening, and arrived. */
  grown: boolean;
  /** Closing, and back whole: the surface may go. */
  gone: boolean;
}

const KEYS = ["a", "b", "depth"] as const;
type Key = (typeof KEYS)[number];
const ALONG: readonly Key[] = ["a", "b"];
const DEPTH: readonly Key[] = ["depth"];

/** A staged group starts once the leading one has come this far, from 0 to 1. */
export const EXTRUSION_STAGE = 0.6;
/** Every key lands within a quarter pixel, then exactly. */
export const EXTRUSION_EPSILON = 0.25;
/** A target that moves less than this is the same target: it does not restart the staging. */
const SAME_TARGET = 0.25;

export class Extrusion {
  private readonly springs: Record<Key, AnalyticSpring>;
  src: ExtrusionPlace;
  dst: ExtrusionPlace;
  closing = false;
  private from: ExtrusionPlace;

  constructor(src: ExtrusionPlace, dst: ExtrusionPlace, config: SpringConfig) {
    this.springs = {
      a: new AnalyticSpring(config, src.a, EXTRUSION_EPSILON),
      b: new AnalyticSpring(config, src.b, EXTRUSION_EPSILON),
      depth: new AnalyticSpring(config, src.depth, EXTRUSION_EPSILON),
    };
    this.src = { ...src };
    this.dst = { ...dst };
    this.from = { ...src };
  }

  current(): ExtrusionPlace {
    return { a: this.springs.a.value, b: this.springs.b.value, depth: this.springs.depth.value };
  }

  velocity(): ExtrusionPlace {
    return {
      a: this.springs.a.velocity,
      b: this.springs.b.velocity,
      depth: this.springs.depth.velocity,
    };
  }

  /** A new place to stand, a new footprint, or the way home: every key keeps its motion. */
  retarget(next: { src?: ExtrusionPlace; dst?: ExtrusionPlace; closing?: boolean }): this {
    const src = next.src ?? this.src;
    const dst = next.dst ?? this.dst;
    const closing = next.closing ?? this.closing;
    const goalBefore = this.closing ? this.src : this.dst;
    const goalAfter = closing ? src : dst;
    const turned =
      closing !== this.closing ||
      KEYS.some((k) => Math.abs(goalAfter[k] - goalBefore[k]) > SAME_TARGET);
    this.src = { ...src };
    this.dst = { ...dst };
    if (turned) this.from = this.current();
    this.closing = closing;
    return this;
  }

  setConfig(config: SpringConfig): this {
    if (!validSpring(config)) throw new RangeError("a spring needs positive stiffness and mass");
    for (const k of KEYS) this.springs[k].config = config;
    return this;
  }

  /** How far a group of keys has come from where it turned, toward `to`, from 0 to 1. */
  private progress(keys: readonly Key[], to: ExtrusionPlace): number {
    let left = 0;
    let whole = 0;
    for (const k of keys) {
      left += Math.abs(this.springs[k].value - to[k]);
      whole += Math.abs(this.from[k] - to[k]);
    }
    return whole < 0.5 ? 1 : Math.max(0, Math.min(1, 1 - left / whole));
  }

  /** One frame: the targets by the style, then every spring by `dt` seconds. */
  step(dt: number, options: { style?: ExtrusionStyle; reduced?: boolean } = {}): ExtrusionFrame {
    const style = options.style ?? "together";
    const reduced = options.reduced ?? false;
    const goal = this.closing ? this.src : this.dst;
    const home = this.closing ? this.dst : this.src;
    // opening, the leading group goes first; closing, the other one leads back
    const lead =
      style === "depthFirst"
        ? this.closing
          ? "along"
          : "depth"
        : style === "alongFirst"
          ? this.closing
            ? "depth"
            : "along"
          : null;
    let alongTo = goal;
    let depthTo = goal;
    if (lead === "depth" && this.progress(DEPTH, goal) < EXTRUSION_STAGE) alongTo = home;
    if (lead === "along" && this.progress(ALONG, goal) < EXTRUSION_STAGE) depthTo = home;
    this.springs.a.aim(alongTo.a);
    this.springs.b.aim(alongTo.b);
    this.springs.depth.aim(depthTo.depth);
    for (const k of KEYS) this.springs[k].advance(dt, reduced);
    const settled = KEYS.every((k) => this.springs[k].settled && this.springs[k].value === goal[k]);
    return {
      ...this.current(),
      settled,
      grown: !this.closing && settled,
      gone: this.closing && settled,
    };
  }
}

/** The extrusion as one more contributor of the matter, for the side it grows from. */
export function extrusionContributor(place: ExtrusionPlace): MatterContributor {
  const u0 = Math.min(place.a, place.b);
  const u1 = Math.max(place.a, place.b);
  return { u0, u1, edge: Math.max(0, place.depth) };
}

/** A content box in the side's frame: [a, b] along the side, `bottom` to `top` across it (top is farther in). */
export interface SideBox {
  a: number;
  b: number;
  bottom: number;
  top: number;
}

export interface ContentClip {
  /** How far the content rides with the matter's edge (carried), across the side. */
  shift: number;
  /** Insets from each side of the box: what lies outside the drawn matter is clipped. */
  a: number;
  b: number;
  top: number;
  bottom: number;
}

/**
 * The content's clip: the part of the content box (at its final place, or carried
 * with the matter's edge) that lies inside the drawn matter, `pad` in from it.
 * Carried, the content never passes below its own foot, the edge it comes out of.
 */
export function contentClip(
  box: SideBox,
  drawn: ExtrusionPlace,
  pad: number,
  carry: boolean,
): ContentClip {
  const shift = carry ? drawn.depth - pad - box.top : 0;
  const top = box.top + shift;
  return {
    shift,
    a: Math.max(0, drawn.a + pad - box.a),
    b: Math.max(0, box.b - (drawn.b - pad)),
    top: Math.max(0, top - (drawn.depth - pad)),
    bottom: Math.max(0, -shift),
  };
}
