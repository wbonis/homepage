// Builds one big triangle mesh out of simple solids. A vertex has 12 floats:
// position 3, normal 3, color 3, then kind (see KIND), house (-1 = none), seed.
import type { Vec3 } from '../greetings/mat.ts';

export const FLOATS = 12;
export const KIND = {
	plain: 0,
	window: 1,
	bulb: 2,
	star: 3,
	wood: 4,
	snow: 5,
	tree: 6,
	egg: 7,
	snowman: 8,
} as const;

export interface Look {
	color: Vec3;
	kind?: number;
	house?: number;
	seed?: number;
}
export type Place = (p: Vec3) => Vec3;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: Vec3): Vec3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
export const hex = (h: number): Vec3 => [
	(((h >> 16) & 255) / 255) ** 2.2,
	(((h >> 8) & 255) / 255) ** 2.2,
	((h & 255) / 255) ** 2.2,
];

/** Rotate around y, then move. */
export function placeAt(x: number, y: number, z: number, turn = 0, scale = 1): Place {
	const [c, s] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
	return (p) => [x + p[0] * c + p[2] * s, y + p[1] * scale, z - p[0] * s + p[2] * c];
}

export function createMesh() {
	const data: number[] = [];

	function vertex(p: Vec3, n: Vec3, look: Look) {
		data.push(...p, ...n, ...look.color, look.kind ?? KIND.plain, look.house ?? -1, look.seed ?? 0);
	}

	/** Flat triangle; the normal points away from `inside`. */
	function tri(a: Vec3, b: Vec3, c: Vec3, inside: Vec3, look: Look) {
		const [u, v] = [sub(b, a), sub(c, a)];
		let n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
		const out = sub(a, inside);
		if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
		for (const p of [a, b, c]) vertex(p, n, look);
	}

	function quad(corners: readonly Vec3[], inside: Vec3, look: Look) {
		const [a, b, c, d] = corners;
		tri(a, b, c, inside, look);
		tri(a, c, d, inside, look);
	}

	/** Axis-aligned box in local space, `min`..`max`, moved by `place`. */
	function box(min: Vec3, max: Vec3, place: Place, look: Look) {
		const c = (i: number): Vec3 =>
			place([i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);
		const mid = place([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]);
		for (const f of [
			[0, 1, 3, 2],
			[4, 5, 7, 6],
			[0, 1, 5, 4],
			[2, 3, 7, 6],
			[0, 2, 6, 4],
			[1, 3, 7, 5],
		])
			quad(f.map(c), mid, look);
	}

	/** Fir skirt standing on y, jagged at the hem; the color blends from `look.color` to `tip`. */
	function cone(
		r: number,
		y0: number,
		y1: number,
		sides: number,
		place: Place,
		look: Look,
		tip: Vec3,
		jagged = false,
	) {
		const slope = r / (y1 - y0);
		const ring = (i: number, k: number, y: number): [Vec3, Vec3] => {
			const a = (i / sides) * Math.PI * 2;
			if (jagged && k && i % 2) [k, y] = [0.8, y + (y1 - y0) * 0.09];
			const o = place([0, 0, 0]);
			const n = sub(place(unit([Math.sin(a), slope, Math.cos(a)])), o);
			return [place([Math.sin(a) * r * k, y, Math.cos(a) * r * k]), unit(n)];
		};
		for (let i = 0; i < sides; i++) {
			const [a, na] = ring(i, 1, y0);
			const [b, nb] = ring(i + 1, 1, y0);
			const [t, nt] = ring(i + 0.5, 0, y1);
			vertex(a, na, look);
			vertex(b, nb, look);
			vertex(t, nt, { ...look, color: tip });
		}
	}

	/** Ball or egg around the local origin; `colors` run in bands from bottom to top. */
	function ball(r: number, stretch: number, place: Place, look: Look, colors: readonly Vec3[]) {
		const [rows, cols] = [10, 14];
		const o = place([0, 0, 0]);
		const at = (i: number, j: number): Vec3 => {
			const [t, a] = [(i / rows) * Math.PI, (j / cols) * Math.PI * 2];
			const y = -Math.cos(t);
			const wide = Math.sin(t) * (1 - (stretch - 1) * 0.35 * y);
			return place([Math.sin(a) * wide * r, y * r * stretch, Math.cos(a) * wide * r]);
		};
		for (let i = 0; i < rows; i++) {
			const color = colors[Math.floor((i / rows) * colors.length)];
			for (let j = 0; j < cols; j++) {
				const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
				for (const p of [a, b, c, a, c, d]) vertex(p, unit(sub(p, o)), { ...look, color });
			}
		}
	}

	/** Surface of revolution around y; profile from bottom to top as [radius, y]. */
	function lathe(profile: readonly (readonly [number, number])[], sides: number, look: Look) {
		for (let j = 0; j + 1 < profile.length; j++) {
			const [[r0, y0], [r1, y1]] = [profile[j], profile[j + 1]];
			const n = unit([y1 - y0, r0 - r1, 0]);
			const at = (i: number, r: number, y: number): [Vec3, Vec3] => {
				const a = (i / sides) * Math.PI * 2;
				const [s, c] = [Math.sin(a), Math.cos(a)];
				return [
					[s * r, y, c * r],
					[s * n[0], n[1], c * n[0]],
				];
			};
			for (let i = 0; i < sides; i++) {
				const [a, b, c, d] = [at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1), at(i, r1, y1)];
				for (const [p, normal] of [a, b, c, a, c, d]) vertex(p, normal, look);
			}
		}
	}

	return { vertex, tri, quad, box, cone, ball, lathe, build: () => new Float32Array(data) };
}

export type Mesh = ReturnType<typeof createMesh>;
