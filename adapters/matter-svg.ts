import type { Vec2 } from "../src/algebra/types";

/**
 * SVG projection of the matter. Hypothesis under test: one polygon gives the
 * material (frame minus hole, even-odd), the clip of what the hole holds, and the
 * rim — so the three cannot disagree. The adapter draws; it decides nothing.
 */

const fixed = (value: number) => String(Math.round(value * 100) / 100);

/** The hole alone: the rim, and the clip-path of the content. */
export function holeOutline(hole: readonly Vec2[]): string {
  if (hole.length === 0) return "";
  const parts = hole.map((p, index) => `${index === 0 ? "M" : "L"}${fixed(p.x)} ${fixed(p.y)}`);
  return `${parts.join("")}Z`;
}

/** The material: the frame's rectangle, then the hole, filled even-odd. */
export function materialPath(width: number, height: number, hole: readonly Vec2[]): string {
  return `M0 0H${fixed(width)}V${fixed(height)}H0Z${holeOutline(hole)}`;
}
