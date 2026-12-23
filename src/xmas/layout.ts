// Where things stand inside the globe (world units, globe center at the origin, y up).

export const HOUSES = 23;
export const GLOBE_R = 5;
export const GROUND_Y = -1.6;
const INNER = 8;

export interface Spot {
	x: number;
	y: number;
	z: number;
	/** rotation around y; the door looks away from the tree */
	turn: number;
}

/** Gentle hills, flat toward the glass. */
export function groundAt(x: number, z: number): number {
	const r = Math.hypot(x, z);
	const hills = Math.sin(x * 1.1 + 0.6) * Math.cos(z * 0.9) * 0.16 + Math.sin(z * 1.7) * 0.05;
	return GROUND_Y + hills * Math.max(0, 1 - r / 5.2) + 0.28 * Math.exp(-r * r * 0.5);
}

/** 8 houses around the tree, 15 in the outer ring, slightly out of line like a real village. */
export function houseSpots(): Spot[] {
	return Array.from({ length: HOUSES }, (_, i) => {
		const inner = i < INNER;
		const n = inner ? INNER : HOUSES - INNER;
		const k = inner ? i : i - INNER;
		const angle = ((k + (inner ? 0.25 : 0)) / n) * Math.PI * 2;
		const r = (inner ? 2.15 : 3.62) + Math.sin(i * 2.4) * 0.12;
		const x = Math.sin(angle) * r;
		const z = Math.cos(angle) * r;
		return { x, y: groundAt(x, z), z, turn: angle + Math.sin(i * 5.1) * 0.25 };
	});
}
