// The invented city on the far bank (z <= 0; the river lies toward the camera): one triangle
// list, and points on its surfaces for the last era. Vertex: position 3, normal 3, local 2
// (meters along and up the wall, for windows), kind, seed, birth.
import type { Vec3 } from '../greetings/mat.ts';

export const FLOATS = 11;
export const KIND = {
	wall: 0,
	roof: 1,
	quay: 2,
	tower: 3,
	wheel: 4,
	bridge: 5,
	church: 6,
	lamp: 7,
};
export const WHEEL: Vec3 = [27, 12.5, 2.5];
export const TOWER_X = 11;

export interface Building {
	x: number;
	z: number;
	w: number;
	d: number;
	h: number;
	seed: number;
	/** era in which it is finished; before that only a low predecessor stands there */
	birth: number;
}
export interface City {
	buildings: Building[];
	mesh: Float32Array;
}

/** Repeatable random numbers: the city is the same for everybody. */
export function random(seed: number) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return s / 2147483647;
	};
}

const ROWS = [
	{ z: -4, low: 3.5, high: 8, width: 4.4, gap: 0.5 },
	{ z: -13, low: 6, high: 15, width: 5.4, gap: 0.9 },
	{ z: -24, low: 9, high: 23, width: 6.2, gap: 1.6 },
	{ z: -37, low: 11, high: 30, width: 7, gap: 2.4 },
];

function place(): Building[] {
	const next = random(2027);
	return ROWS.flatMap((row, r) => {
		const out: Building[] = [];
		let x = -118 + next() * 4;
		while (x < 118) {
			const w = row.width * (0.7 + next() * 0.7);
			// high in the middle, lower toward the edges
			const center = Math.exp(-(((x - 4) / 46) ** 2));
			const h = row.low + (row.high - row.low) * next() * (0.25 + 0.9 * center);
			const tall = h > row.low + (row.high - row.low) * 0.45;
			const birth = tall ? Math.floor(next() * 4.99) : Math.floor(next() * 1.6);
			const [seed, z] = [next(), row.z - next() * 3];
			// keep the front row clear for the church
			if (r > 0 || Math.abs(x + 11.5) > 5.5) out.push({ x, z, w, d: w * 0.9, h, seed, birth });
			x += w + row.gap * (0.4 + next());
		}
		return out;
	});
}

interface Look {
	kind: number;
	seed?: number;
	birth?: number;
}

function builder() {
	const out: number[] = [];
	const quad = (corners: readonly Vec3[], n: Vec3, look: Look, size: readonly [number, number]) => {
		const [w, h] = size;
		const local = [
			[0, 0],
			[w, 0],
			[w, h],
			[0, h],
		];
		for (const i of [0, 1, 2, 0, 2, 3])
			out.push(...corners[i], ...n, ...local[i], look.kind, look.seed ?? 0, look.birth ?? 0);
	};
	const box = (
		x0: number,
		y0: number,
		z0: number,
		x1: number,
		y1: number,
		z1: number,
		look: Look,
	) => {
		const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
		const top = look.kind === KIND.wall ? { ...look, kind: KIND.roof } : look;
		quad(
			[
				[x0, y0, z1],
				[x1, y0, z1],
				[x1, y1, z1],
				[x0, y1, z1],
			],
			[0, 0, 1],
			look,
			[w, h],
		);
		quad(
			[
				[x1, y0, z1],
				[x1, y0, z0],
				[x1, y1, z0],
				[x1, y1, z1],
			],
			[1, 0, 0],
			look,
			[d, h],
		);
		quad(
			[
				[x0, y0, z0],
				[x0, y0, z1],
				[x0, y1, z1],
				[x0, y1, z0],
			],
			[-1, 0, 0],
			look,
			[d, h],
		);
		quad(
			[
				[x0, y1, z1],
				[x1, y1, z1],
				[x1, y1, z0],
				[x0, y1, z0],
			],
			[0, 1, 0],
			top,
			[w, d],
		);
	};
	/** Round things: n sides, radius r0 at y0 and r1 at y1 */
	const prism = (c: Vec3, r0: number, r1: number, h: number, n: number, look: Look) => {
		for (let i = 0; i < n; i++) {
			const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
			const at = (t: number, r: number, y: number): Vec3 => [
				c[0] + Math.cos(t) * r,
				c[1] + y,
				c[2] - Math.sin(t) * r,
			];
			const m = (a + b) / 2;
			const side = (Math.PI * 2 * Math.max(r0, r1)) / n;
			const n3: Vec3 = [Math.cos(m), 0, -Math.sin(m)];
			quad([at(a, r0, 0), at(b, r0, 0), at(b, r1, h), at(a, r1, h)], n3, look, [side, h]);
		}
	};
	/** A bar from a to b that faces the camera */
	const bar = (a: Vec3, b: Vec3, width: number, look: Look) => {
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const l = Math.hypot(dx, dy) || 1;
		const [ox, oy] = [(-dy / l) * width, (dx / l) * width];
		const corners: Vec3[] = [
			[a[0] - ox, a[1] - oy, a[2]],
			[b[0] - ox, b[1] - oy, b[2]],
			[b[0] + ox, b[1] + oy, b[2]],
			[a[0] + ox, a[1] + oy, a[2]],
		];
		quad(corners, [0, 0, 1], look, [l, width * 2]);
	};
	return { out, box, prism, bar };
}
type Builder = ReturnType<typeof builder>;

function tower({ prism }: Builder) {
	const look = { kind: KIND.tower };
	const z = -18;
	prism([TOWER_X, 0, z], 1.5, 0.8, 27, 12, look);
	prism([TOWER_X, 27, z], 0.9, 3.1, 1.6, 20, look);
	prism([TOWER_X, 28.6, z], 3.1, 3.1, 1.5, 20, look);
	prism([TOWER_X, 30.1, z], 3.1, 1.1, 1.3, 20, look);
	prism([TOWER_X, 31.4, z], 0.5, 0.1, 11, 8, look);
}

function church({ box, prism }: Builder) {
	const look = { kind: KIND.church, seed: 0.4 };
	box(-15.5, 0, -8, -7.5, 5, -2, look);
	for (const x of [-14.4, -8.6]) {
		box(x - 1.2, 0, -4, x + 1.2, 10, -1.6, look);
		prism([x, 10, -2.8], 1.7, 0.05, 7.5, 4, look);
	}
}

function wheel({ bar, prism }: Builder) {
	const look = { kind: KIND.wheel };
	const [cx, cy, cz] = WHEEL;
	const [r, n] = [9.5, 24];
	const at = (i: number, q: number): Vec3 => {
		const a = (i / n) * Math.PI * 2;
		return [cx + Math.cos(a) * q, cy + Math.sin(a) * q, cz];
	};
	for (let i = 0; i < n; i++) {
		bar(at(i, r), at(i + 1, r), 0.16, look);
		bar(at(i, r - 0.9), at(i + 1, r - 0.9), 0.08, look);
		if (i % 2 === 0) bar(at(i, 0), at(i, r), 0.06, look);
		if (i % 2 === 0) bar(at(i, r + 0.25), at(i, r + 1.25), 0.45, { ...look, seed: (i + 1) / n });
	}
	const legs = { kind: KIND.bridge };
	bar([cx, cy, cz - 0.4], [cx - 5, 0, cz - 0.4], 0.25, legs);
	bar([cx, cy, cz - 0.4], [cx + 5, 0, cz - 0.4], 0.25, legs);
	prism([cx, cy - 0.4, cz], 0.6, 0.6, 0.8, 8, legs);
}

/** A cable-stayed bridge along the bank on the left, over a side arm of the river */
function bridge({ box, bar }: Builder) {
	const look = { kind: KIND.bridge };
	const z = 5;
	box(-125, 3, z - 1, -20, 3.6, z + 1, look);
	for (const x of [-44, -88]) {
		box(x - 0.6, 0, z - 0.6, x + 0.6, 19, z + 0.6, look);
		for (let i = 1; i <= 8; i++)
			for (const side of [-1, 1])
				bar([x, 19 - i * 0.7, z], [x + side * i * 2.7, 3.6, z], 0.05, look);
	}
	for (let x = -124; x <= -20; x += 4)
		box(x - 0.14, 3.6, z + 0.8, x + 0.14, 4.9, z + 1, { kind: KIND.lamp, seed: 0.5 });
}

function quay({ box }: Builder) {
	box(-140, 0, -60, 140, 1.1, 0.6, { kind: KIND.quay });
	for (let x = -138; x <= 138; x += 3.4)
		box(x - 0.11, 1.1, 0.2, x + 0.11, 2.5, 0.42, { kind: KIND.lamp, seed: 0.2 });
}

export function buildCity(): City {
	const buildings = place();
	const b = builder();
	quay(b);
	for (const { x, z, w, d, h, seed, birth } of buildings) {
		b.box(x - w / 2, 0, z - d, x + w / 2, h, z, { kind: KIND.wall, seed, birth });
		// a smaller top floor breaks up the flat roofs of the tall ones
		if (h > 14)
			b.box(x - w / 4, h, z - d * 0.7, x + w / 4, h * 1.09, z - d * 0.3, {
				kind: KIND.wall,
				seed,
				birth,
			});
	}
	for (const part of [tower, church, wheel, bridge]) part(b);
	return { buildings, mesh: new Float32Array(b.out) };
}

/** Thin landmarks need more light than their area gives them, the quay less */
function lightWeight(kind: number): number {
	if (kind === KIND.quay) return 0.03;
	return kind >= KIND.tower ? 5 : 1;
}

/** `count` points on the visible surfaces, evenly by area; walls get theirs at the windows. */
export function scatter({ mesh }: City, count: number): Float32Array {
	const next = random(31);
	const triangles = mesh.length / FLOATS / 3;
	const sums = new Float32Array(triangles);
	const p = (t: number, v: number, k: number) => mesh[(t * 3 + v) * FLOATS + k];
	let sum = 0;
	for (let t = 0; t < triangles; t++) {
		const [ax, ay, az, bx, by, bz] = [0, 1, 2]
			.map((k) => [p(t, 1, k) - p(t, 0, k), p(t, 2, k) - p(t, 0, k)])
			.reduce<number[]>((all, [a, b], k) => ((all[k] = a), (all[k + 3] = b), all), []);
		const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
		sum += area * lightWeight(p(t, 0, 8));
		sums[t] = sum;
	}
	const find = (v: number) => {
		let [lo, hi] = [0, triangles - 1];
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (sums[mid] < v) lo = mid + 1;
			else hi = mid;
		}
		return lo;
	};
	const out = new Float32Array(count * 3);
	for (let i = 0; i < count; i++) {
		const t = find(next() * sum);
		const [u, v] = [Math.sqrt(next()), next()];
		for (let k = 0; k < 3; k++)
			out[i * 3 + k] = p(t, 0, k) * (1 - u) + p(t, 1, k) * u * (1 - v) + p(t, 2, k) * u * v;
	}
	return out;
}
