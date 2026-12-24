// The small models, built from a few shapes. Vertex: position 3, normal 3, color 3 and glow
// (below 0: painted in the color of the instance). The nose of everything that moves is -z.
import type { Vec3 } from '../../greetings/mat.ts';
import { WHEEL_R } from './town.ts';

type Paint = readonly [number, number, number, number];
const PAINTED: Paint = [1, 1, 1, -1];
const WHITE: Paint = [0.62, 0.61, 0.58, 0];
const DARK: Paint = [0.05, 0.06, 0.08, 0];
const GLASS: Paint = [0.04, 0.09, 0.13, 0];
const STEEL: Paint = [0.5, 0.5, 0.52, 0];
const PINK: Paint = [0.95, 0.12, 0.38, 0];
const TEAL: Paint = [0.02, 0.42, 0.46, 0];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const normal = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
	const [u, v] = [sub(b, a), sub(c, a)];
	const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
	const l = Math.hypot(...n) || 1;
	return [n[0] / l, n[1] / l, n[2] / l];
};

function model() {
	const out: number[] = [];
	const tri = (a: Vec3, b: Vec3, c: Vec3, paint: Paint, n = normal(a, b, c)) => {
		for (const p of [a, b, c]) out.push(...p, ...n, ...paint);
	};
	const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, paint: Paint) => {
		tri(a, b, c, paint);
		tri(a, c, d, paint);
	};
	/** Box around `at`; `taper` makes the upper side smaller */
	const box = (at: Vec3, size: Vec3, paint: Paint, taper = 1) => {
		const [w, h, d] = size.map((v) => v / 2);
		const p = (x: number, y: number, z: number): Vec3 => {
			const t = y > 0 ? taper : 1;
			return [at[0] + x * w * t, at[1] + y * h, at[2] + z * d * t];
		};
		const [a, b, c, e] = [p(-1, -1, 1), p(1, -1, 1), p(1, -1, -1), p(-1, -1, -1)];
		const [f, g, k, l] = [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)];
		quad(a, b, g, f, paint);
		quad(b, c, k, g, paint);
		quad(c, e, l, k, paint);
		quad(e, a, f, l, paint);
		quad(f, g, k, l, paint);
		quad(e, c, b, a, paint);
	};
	/** Round body along z through rings [z, y, rx, ry]; smooth normals */
	const hull = (
		rings: readonly (readonly [number, number, number, number])[],
		n: number,
		paint: (z: number, up: number) => Paint,
		x = 0,
	) => {
		const at = (i: number, k: number): Vec3 => {
			const [z, y, rx, ry] = rings[i];
			const a = (k / n) * Math.PI * 2;
			return [x + Math.cos(a) * rx, y + Math.sin(a) * ry, z];
		};
		const soft = (k: number, slope: number): Vec3 => {
			const a = (k / n) * Math.PI * 2;
			return [Math.cos(a), Math.sin(a), slope];
		};
		for (let i = 0; i < rings.length - 1; i++) {
			const slope = (rings[i][2] - rings[i + 1][2]) / (rings[i + 1][0] - rings[i][0] || 1);
			for (let k = 0; k < n; k++) {
				const color = paint(
					(rings[i][0] + rings[i + 1][0]) / 2,
					Math.sin(((k + 0.5) / n) * Math.PI * 2),
				);
				for (const [r, j] of [
					[i, k],
					[i, k + 1],
					[i + 1, k + 1],
					[i, k],
					[i + 1, k + 1],
					[i + 1, k],
				])
					out.push(...at(r, j), ...soft(j, slope), ...color);
			}
		}
	};
	/** Upright pipe or cone */
	const pipe = (at: Vec3, r0: number, r1: number, h: number, n: number, paint: Paint) => {
		const p = (k: number, r: number, y: number): Vec3 => {
			const a = (k / n) * Math.PI * 2;
			return [at[0] + Math.cos(a) * r, at[1] + y, at[2] + Math.sin(a) * r];
		};
		for (let k = 0; k < n; k++) {
			quad(p(k + 1, r0, 0), p(k, r0, 0), p(k, r1, h), p(k + 1, r1, h), paint);
			if (r1 > 0.05) tri(p(k, r1, h), [at[0], at[1] + h, at[2]], p(k + 1, r1, h), paint);
		}
	};
	const strut = (a: Vec3, b: Vec3, w: number, paint: Paint) => {
		quad(
			[a[0] - w, a[1], a[2]],
			[a[0] + w, a[1], a[2]],
			[b[0] + w, b[1], b[2]],
			[b[0] - w, b[1], b[2]],
			paint,
		);
		quad(
			[a[0], a[1], a[2] - w],
			[a[0], a[1], a[2] + w],
			[b[0], b[1], b[2] + w],
			[b[0], b[1], b[2] - w],
			paint,
		);
	};
	return { box, hull, pipe, strut, quad, tri, done: () => new Float32Array(out) };
}

export const MESH_FLOATS = 10;

/** Curved wing: thick in front, thin behind, tips swept and raised, with painted stripes */
function wing(m: ReturnType<typeof model>) {
	// distance from the middle, front edge, back edge, height, color of the piece outside of it
	const ribs = [
		[0, -2.05, 0.35, 1.62, WHITE],
		[4.2, -2.05, 0.35, 1.72, TEAL],
		[4.9, -2.03, 0.33, 1.74, WHITE],
		[5.9, -1.95, 0.25, 1.78, PINK],
		[7.4, -1.7, 0.05, 1.86, PINK],
		[7.95, -1.2, -0.25, 2.15, PINK],
	] as const;
	const profile = [
		[0, 0],
		[0.12, 0.15],
		[0.38, 0.19],
		[1, 0.02],
		[0.4, -0.05],
	] as const;
	for (const s of [-1, 1])
		ribs.slice(0, -1).forEach((a, i) => {
			const b = ribs[i + 1];
			const p = (r: typeof a | typeof b, k: number): Vec3 => {
				const [along, up] = profile[k % profile.length];
				return [s * r[0], r[3] + up * (r[2] - r[1]) * 0.45, r[1] + (r[2] - r[1]) * along];
			};
			for (let k = 0; k < profile.length; k++) {
				if (s > 0) m.quad(p(a, k), p(a, k + 1), p(b, k + 1), p(b, k), a[4]);
				else m.quad(p(b, k), p(b, k + 1), p(a, k + 1), p(a, k), a[4]);
			}
		});
}

export function planeMesh(): Float32Array {
	const m = model();
	const body = (z: number, up: number): Paint => {
		if (z < -4.4) return STEEL;
		if (up > 0.35 && z < -0.4 && z > -2.9) return GLASS;
		if (up > -0.3 && up < 0.1) return PINK;
		return up < -0.3 ? TEAL : WHITE;
	};
	m.hull(
		[
			[-5.3, 0, 0.1, 0.1],
			[-5, 0, 0.55, 0.55],
			[-4.4, 0, 0.8, 0.8],
			[-3, 0.05, 0.95, 1],
			[-2.2, 0.3, 1, 1.25],
			[-0.4, 0.3, 1, 1.25],
			[1, 0.15, 0.85, 1],
			[3.4, 0.25, 0.45, 0.55],
			[5.6, 0.4, 0.12, 0.25],
		],
		18,
		body,
	);
	wing(m);
	for (const s of [-1, 1]) {
		m.strut([s * 0.8, -0.5, -0.8], [s * 4.2, 1.55, -0.9], 0.09, STEEL);
		for (const z of [-2.2, 0.8]) m.strut([s * 0.6, -0.6, z], [s * 1.8, -1.7, z], 0.08, STEEL);
		m.hull(
			[
				[-5, -1.75, 0.05, 0.05],
				[-4.2, -1.95, 0.4, 0.35],
				[-2, -2, 0.52, 0.48],
				[1.4, -1.95, 0.46, 0.42],
				[3.6, -1.75, 0.12, 0.12],
			],
			10,
			(_, up) => (up < 0 ? TEAL : WHITE),
			s * 1.8,
		);
	}
	m.box([0, 0.55, 5], [4.6, 0.14, 1.2], WHITE, 0.92);
	m.box([0, 1.55, 5.2], [0.16, 2.3, 1.5], PINK, 0.72);
	m.box([-7.95, 2.15, -0.9], [0.14, 0.14, 0.2], [1, 0.05, 0.05, 6]);
	m.box([7.95, 2.15, -0.9], [0.14, 0.14, 0.2], [0.05, 1, 0.2, 6]);
	return m.done();
}

/** Blades that are turned by the renderer */
export function propellerMesh(): Float32Array {
	const m = model();
	for (const a of [0, 1, 2].map((i) => (i * Math.PI * 2) / 3)) {
		const [c, s] = [Math.cos(a), Math.sin(a)];
		const p = (along: number, across: number): Vec3 => [
			c * along - s * across,
			s * along + c * across,
			-5.15,
		];
		m.quad(p(0.1, -0.12), p(1.65, -0.16), p(1.65, 0.1), p(0.1, 0.12), DARK);
	}
	m.pipe([0, -0.1, -5.2], 0.2, 0.2, 0.2, 8, PINK);
	return m.done();
}

export function boatMesh(): Float32Array {
	const m = model();
	const deck = (z: number) => 1.9 * Math.sqrt(Math.max(0, 1 - Math.max(0, (-z - 1) / 7) ** 2));
	const zs = [6, 3, 0, -2, -4, -6, -7.4, -8];
	for (let i = 0; i < zs.length - 1; i++) {
		const [a, b] = [zs[i], zs[i + 1]];
		for (const s of [-1, 1]) {
			m.quad(
				[s * deck(a) * 0.6, 0, a],
				[s * deck(b) * 0.55, 0, b],
				[s * deck(b), 1.5, b],
				[s * deck(a), 1.5, a],
				PAINTED,
			);
		}
		m.quad([-deck(a), 1.45, a], [deck(a), 1.45, a], [deck(b), 1.45, b], [-deck(b), 1.45, b], WHITE);
	}
	m.quad([-1.1, 0, 6], [1.1, 0, 6], [1.9, 1.5, 6], [-1.9, 1.5, 6], PAINTED);
	m.box([0, 2.1, 0.6], [2.7, 1.3, 5], GLASS, 0.78);
	m.box([0, 2.85, 1], [2.5, 0.16, 4.4], WHITE);
	m.box([0, 3.3, 2.2], [0.1, 0.9, 0.1], STEEL);
	m.box([0, 3.8, 2.2], [0.18, 0.18, 0.18], [1, 0.9, 0.7, 5]);
	return m.done();
}

export function carMesh(): Float32Array {
	const m = model();
	m.box([0, 0.72, 0], [1.9, 0.62, 4.5], PAINTED, 0.95);
	m.box([0, 1.25, 0.25], [1.65, 0.55, 2.2], GLASS, 0.76);
	m.box([0, 1.54, 0.3], [1.2, 0.05, 1.5], PAINTED);
	for (const s of [-1, 1]) {
		for (const z of [-1.4, 1.4]) m.box([s * 0.86, 0.36, z], [0.24, 0.7, 0.7], DARK);
		m.box([s * 0.66, 0.78, -2.24], [0.4, 0.18, 0.1], [1, 0.88, 0.62, 7]);
		m.box([s * 0.66, 0.82, 2.24], [0.42, 0.16, 0.1], [1, 0.04, 0.02, 5]);
	}
	return m.done();
}

export function umbrellaMesh(): Float32Array {
	const m = model();
	const [r, n] = [1.5, 10];
	const rim = (k: number): Vec3 => [
		Math.cos((k / n) * Math.PI * 2) * r,
		2.1,
		Math.sin((k / n) * Math.PI * 2) * r,
	];
	for (let k = 0; k < n; k++) m.tri(rim(k + 1), rim(k), [0, 2.75, 0], k % 2 ? PAINTED : WHITE);
	m.strut([0, 0, 0], [0, 2.7, 0], 0.04, WHITE);
	m.quad([0.6, 0.12, -1.1], [1.6, 0.12, -1.1], [1.6, 0.12, 1.1], [0.6, 0.12, 1.1], PAINTED);
	return m.done();
}

export function treeMesh(): Float32Array {
	const m = model();
	m.pipe([0, 0, 0], 0.3, 0.2, 3, 5, [0.2, 0.14, 0.09, 0]);
	const ball = (at: Vec3, r: number, light: number) => {
		const [rows, n] = [4, 7];
		const p = (i: number, k: number): Vec3 => {
			const [a, b] = [(i / rows) * Math.PI, (k / n) * Math.PI * 2];
			const bumpy = r * (0.86 + 0.24 * Math.abs(Math.sin(i * 7.3 + (k % n) * 4.1 + r)));
			return [
				at[0] + Math.sin(a) * Math.cos(b) * bumpy,
				at[1] + Math.cos(a) * bumpy * 0.8,
				at[2] + Math.sin(a) * Math.sin(b) * bumpy,
			];
		};
		for (let i = 0; i < rows; i++)
			for (let k = 0; k < n; k++)
				m.quad(p(i, k + 1), p(i, k), p(i + 1, k), p(i + 1, k + 1), [
					0.09 * light,
					0.19 * light,
					0.045 * light,
					0,
				]);
	};
	ball([0, 4.8, 0], 2.9, 1);
	ball([1.7, 4, 0.9], 2, 1.25);
	ball([-1.3, 4.2, -1.2], 2.1, 0.8);
	return m.done();
}

export function ringMesh(r: number): Float32Array {
	const m = model();
	const [n, k] = [48, 6];
	const p = (i: number, j: number): Vec3 => {
		const [a, b] = [(i / n) * Math.PI * 2, (j / k) * Math.PI * 2];
		const q = r + Math.cos(b) * 0.55;
		return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * 0.55];
	};
	for (let i = 0; i < n; i++)
		for (let j = 0; j < k; j++)
			m.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), [1, 1, 1, -7]);
	return m.done();
}

/** The wheel on the pier, around its own axis */
export function wheelMesh(): Float32Array {
	const m = model();
	const n = 28;
	const at = (i: number, r: number, z: number): Vec3 => [
		Math.cos((i / n) * Math.PI * 2) * r,
		Math.sin((i / n) * Math.PI * 2) * r,
		z,
	];
	const colors: Paint[] = [
		[1, 0.1, 0.45, 3.4],
		[0.1, 0.75, 1, 3.4],
		[1, 0.5, 0.1, 3.4],
		[0.5, 0.2, 1, 3.4],
	];
	for (let i = 0; i < n; i++) {
		for (const z of [-1.6, 1.6]) {
			m.quad(
				at(i, WHEEL_R - 0.35, z),
				at(i + 1, WHEEL_R - 0.35, z),
				at(i + 1, WHEEL_R + 0.35, z),
				at(i, WHEEL_R + 0.35, z),
				colors[i % 4],
			);
			if (i % 2 === 0) m.strut(at(i, 0, z), at(i, WHEEL_R, z), 0.13, WHITE);
		}
		m.strut(at(i, WHEEL_R, -1.6), at(i, WHEEL_R, 1.6), 0.12, WHITE);
		if (i % 2 === 0)
			m.box(at(i, WHEEL_R + 1.7, 0), [2.3, 2.3, 2.3], [
				...colors[(i / 2) % 4].slice(0, 3),
				0.25,
			] as unknown as Paint);
	}
	return m.done();
}

/** What moved here from the city of the night: television tower and church, plus wheel legs */
export function landmarkMesh(): Float32Array {
	const m = model();
	const tower: Vec3 = [-1390, 0, 430];
	const up = (y: number): Vec3 => [tower[0], y, tower[2]];
	m.pipe(up(0), 11, 5, 170, 20, STEEL);
	m.pipe(up(170), 5, 20, 9, 28, WHITE);
	m.pipe(up(179), 20, 20, 7, 28, GLASS);
	m.pipe(up(180.5), 20.2, 20.2, 0.9, 28, [1, 0.16, 0.45, 4]);
	m.pipe(up(186), 20, 6, 8, 28, WHITE);
	m.pipe(up(194), 2.5, 0.4, 62, 8, [0.8, 0.2, 0.2, 0]);
	m.pipe(up(256), 0.9, 0.9, 1.6, 6, [1, 0.05, 0.05, 8]);
	const stone: Paint = [0.55, 0.42, 0.33, 0];
	m.box([-1030, 9, 318], [18, 18, 34], stone);
	for (const x of [-1039, -1021]) {
		m.box([x, 17, 298], [9, 34, 9], stone);
		m.pipe([x, 34, 298], 6, 0.05, 24, 4, [0.16, 0.36, 0.32, 0]);
	}
	for (const s of [-1, 1])
		for (const z of [-3.2, 3.2])
			m.strut([655 + s * 17, 5, 250 + z], [655, 39, 250 + z], 0.5, WHITE);
	return m.done();
}
