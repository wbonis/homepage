// Twelve rings, one wish each, and the round trip that the autopilot flies through them.
import type { Vec3 } from '../../greetings/mat.ts';

export interface Ring {
	at: Vec3;
	wish: string;
}
const ring = (wish: string, ...at: Vec3): Ring => ({ at, wish });

export const RING_R = 15;
export const RINGS: readonly Ring[] = [
	ring('Rückenwind', 500, 46, 620),
	ring('Gesundheit', 535, 28, 250),
	ring('Mut', 362, 30, -200),
	ring('Gutes Essen', 380, 70, -760),
	ring('Zeit', 40, 150, -1040),
	ring('Freunde am Tisch', -440, 60, -700),
	ring('Quatsch', -442, 13, -350),
	ring('Weniger Passwörter', -800, 60, -40),
	ring('Große Aussichten', -1210, 85, 10),
	ring('Freie Parkplätze', -1760, 205, 330),
	ring('Musik', -900, 120, 760),
	ring('Liebe', -230, 55, 420),
];

/** Points between the rings that keep the autopilot clear of the houses */
const VIA: Readonly<Record<number, readonly Vec3[]>> = {
	3: [[330, 130, -960]],
	5: [[-440, 24, -500]],
	6: [[-460, 30, -200]],
	7: [[-960, 78, 10]],
	8: [
		[-1420, 110, 10],
		[-1660, 150, 20],
	],
	9: [[-1330, 270, 640]],
	11: [
		[-120, 110, 760],
		[330, 90, 1000],
	],
};
export const ROUTE: readonly Vec3[] = RINGS.flatMap((r, i) => [r.at, ...(VIA[i] ?? [])]);

/** All rings, beginning with the one that comes next at `t` on the route */
export function ringsFrom(t: number): number[] {
	const first = RINGS.findIndex((r) => ROUTE.indexOf(r.at) > t + 0.25);
	return RINGS.map((_, i) => (i + Math.max(0, first)) % RINGS.length);
}

const spline = (a: number, b: number, c: number, d: number, t: number) =>
	0.5 *
	(2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

/** `t` counts route points; the route is closed. */
export function routeAt(t: number): Vec3 {
	const n = ROUTE.length;
	const i = Math.floor(t);
	const p = [-1, 0, 1, 2].map((k) => ROUTE[(((i + k) % n) + n) % n]);
	const at = (k: 0 | 1 | 2) => spline(p[0][k], p[1][k], p[2][k], p[3][k], t - i);
	return [at(0), at(1), at(2)];
}
