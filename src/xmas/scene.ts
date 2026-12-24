// The things in the globe: ground, 23 houses, the big tree, small firs, and the wooden base.
import { GLOBE_R, GROUND_Y, groundAt, houseSpots, type Spot } from './layout.ts';
import type { Vec3 } from '../greetings/mat.ts';
import { EGGS } from './eggs.ts';
import { createMesh, hex, KIND, type Mesh, type Place, placeAt } from './mesh.ts';

const WALLS = [0xd9a066, 0xc4574a, 0xe7cfa0, 0x8fa9b8, 0xb9764f, 0xd8b4a0, 0x9fb38a].map(hex);
const SNOW = hex(0xe8f1ff);
const BULBS = [0xff4a3d, 0xffc23d, 0x4ad0ff, 0x7dff6a, 0xff7ad9].map(hex);
/** Height of the star above the globe center */
export const STAR_Y = 2.75;

function windows(m: Mesh, place: Place, house: number, w: number, h: number, d: number) {
	const look = (seed: number) => ({ color: hex(0xffc46b), kind: KIND.window, house, seed });
	const s = 0.075;
	const pane = (x: number, y: number, z: number, side: boolean, seed: number) =>
		m.box(
			side ? [x - 0.012, y - s, z - s] : [x - s, y - s, z - 0.012],
			side ? [x + 0.012, y + s, z + s] : [x + s, y + s, z + 0.012],
			place,
			look(seed),
		);
	for (const z of [d / 2, -d / 2]) {
		pane(-w * 0.27, h * 0.55, z, false, 0.1);
		pane(w * 0.27, h * 0.55, z, false, 0.4);
		pane(0, h + 0.12, z, false, 0.8);
	}
	for (const x of [w / 2, -w / 2]) {
		pane(x, h * 0.55, -d * 0.24, true, 0.3);
		pane(x, h * 0.55, d * 0.24, true, 0.6);
	}
}

/** Thick snowy roof: two slabs that meet at the ridge. */
function roof(m: Mesh, place: Place, house: number, w: number, h: number, d: number) {
	const rise = w * 0.62;
	const [x, z, t] = [w / 2 + 0.09, d / 2 + 0.09, 0.075];
	const low = h - 0.07;
	const look = { color: SNOW, kind: KIND.snow, house };
	for (const side of [-1, 1]) {
		const p = (px: number, py: number, pz: number) => place([px * side, py, pz]);
		const mid = p(x / 2, h + rise / 2, 0);
		const top = [
			p(0, h + rise + t, -z),
			p(x, low + t, -z),
			p(x, low + t, z),
			p(0, h + rise + t, z),
		];
		const under = [p(0, h + rise, -z), p(x, low, -z), p(x, low, z), p(0, h + rise, z)];
		m.quad(top, mid, look);
		m.quad(under, mid, { ...look, color: hex(0x5b4030), kind: KIND.plain });
		for (const [a, b] of [
			[0, 1],
			[1, 2],
			[2, 3],
		])
			m.quad([top[a], top[b], under[b], under[a]], mid, look);
	}
	return rise;
}

function house(m: Mesh, spot: Spot, i: number) {
	const place = placeAt(spot.x, spot.y - 0.05, spot.z, spot.turn);
	const w = 0.62 + (i % 3) * 0.06;
	const d = 0.6 + (i % 4) * 0.05;
	const h = 0.46 + ((i * 7) % 5) * 0.05;
	const wall = { color: WALLS[i % WALLS.length], house: i };
	m.box([-w / 2, 0, -d / 2], [w / 2, h, d / 2], place, wall);
	const rise = roof(m, place, i, w, h, d);
	for (const z of [d / 2, -d / 2]) {
		const gable = [place([-w / 2, h, z]), place([w / 2, h, z]), place([0, h + rise, z])];
		m.tri(gable[0], gable[1], gable[2], place([0, h, 0]), wall);
	}
	const door = { color: hex(0x4a2a1c), house: i };
	m.box([-0.07, 0, d / 2 - 0.01], [0.07, 0.26, d / 2 + 0.02], place, door);
	const brick = { color: hex(0x8a4438), house: i };
	m.box([w * 0.2, h, -0.06], [w * 0.2 + 0.12, h + rise + 0.1, 0.06], place, brick);
	const cap = { color: SNOW, kind: KIND.snow, house: i };
	m.box(
		[w * 0.2 - 0.01, h + rise + 0.1, -0.07],
		[w * 0.2 + 0.13, h + rise + 0.14, 0.07],
		place,
		cap,
	);
	windows(m, place, i, w, h, d);
}

function fir(m: Mesh, place: Place, seed: number) {
	const look = { color: hex(0x0f3a2a), seed };
	m.box([-0.05, 0, -0.05], [0.05, 0.2, 0.05], place, { color: hex(0x4a2f20) });
	for (const [r, y0, y1] of [
		[0.36, 0.12, 0.62],
		[0.28, 0.4, 0.88],
		[0.19, 0.68, 1.12],
	])
		m.cone(r, y0, y1, 14, place, look, hex(0xdfeaf5), true);
}

function bigTree(m: Mesh) {
	const y = groundAt(0, 0) - 0.05;
	const place = placeAt(0, y, 0);
	const green = { color: hex(0x0c4a2f), kind: KIND.tree };
	m.box([-0.14, 0, -0.14], [0.14, 0.5, 0.14], place, { color: hex(0x4a2f20), kind: KIND.tree });
	const layers = [
		[1.42, 0.35, 1.75],
		[1.18, 1.0, 2.4],
		[0.93, 1.7, 3.0],
		[0.68, 2.4, 3.6],
		[0.42, 3.1, 4.05],
	];
	for (const [r, y0, y1] of layers) m.cone(r, y0, y1, 32, place, green, hex(0xa9cfc4), true);
	const count = 110;
	for (let i = 0; i < count; i++) {
		const t = i / count;
		const [r, y0, y1] = layers[Math.min(4, Math.floor(t * 5))];
		const f = ((t * 5) % 1) * 0.45;
		const a = i * 2.39996;
		const at = (1 - f) * r + 0.02;
		const by = y + y0 + (y1 - y0) * f;
		const bulb = placeAt(Math.sin(a) * at, by, Math.cos(a) * at, a, 0.055);
		const look = { color: BULBS[i % BULBS.length], kind: KIND.bulb, seed: (i * 0.618) % 1 };
		m.cone(1, 0, 1.3, 5, bulb, look, look.color);
		m.cone(1, 0, -1.3, 5, bulb, look, look.color);
	}
}

/** Five-pointed star, double pyramid. */
function star(m: Mesh) {
	const at = (i: number): Vec3 => {
		const r = i % 2 ? 0.16 : 0.4;
		const a = (i / 10) * Math.PI * 2;
		return [Math.sin(a) * r, STAR_Y + Math.cos(a) * r, 0];
	};
	const look = { color: hex(0xffd873), kind: KIND.star };
	for (let i = 0; i < 10; i++)
		for (const z of [0.12, -0.12]) m.tri(at(i), at(i + 1), [0, STAR_Y, z], [0, STAR_Y, 0], look);
}

function ground(m: Mesh) {
	const [rings, sides] = [16, 72];
	const max = Math.sqrt(GLOBE_R ** 2 - GROUND_Y ** 2) - 0.04;
	const look = { color: SNOW, kind: KIND.snow };
	const point = (ring: number, i: number): Vec3 => {
		const r = (ring / rings) * max;
		const a = (i / sides) * Math.PI * 2;
		const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
		return [x, groundAt(x, z), z];
	};
	const normal = ([x, , z]: Vec3): Vec3 => {
		const e = 0.05;
		const dx = (groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e);
		const dz = (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e);
		const l = Math.hypot(dx, 1, dz);
		return [-dx / l, 1 / l, -dz / l];
	};
	for (let ring = 0; ring < rings; ring++)
		for (let i = 0; i < sides; i++) {
			const [a, b, c, d] = [
				point(ring, i),
				point(ring + 1, i),
				point(ring + 1, i + 1),
				point(ring, i + 1),
			];
			for (const p of [a, b, c, a, c, d]) m.vertex(p, normal(p), look);
		}
}

function base(m: Mesh) {
	const cap = Array.from({ length: 8 }, (_, i): [number, number] => {
		const y = -3.7 + (i / 7) * (GROUND_Y + 3.7);
		return [Math.sqrt((GLOBE_R - 0.05) ** 2 - y * y), y];
	});
	m.lathe(cap, 72, { color: hex(0xaebfda), kind: KIND.snow });
	const wood = { color: hex(0x6e3319), kind: KIND.wood };
	const gold = { color: hex(0xd9a441), kind: KIND.wood, seed: 1 };
	m.lathe(
		[
			[0, -5.75],
			[5.05, -5.75],
			[5.05, -5.35],
			[4.75, -5.15],
			[4.35, -4.5],
			[4.2, -3.75],
		],
		72,
		wood,
	);
	m.lathe(
		[
			[4.2, -3.75],
			[4.34, -3.66],
			[4.34, -3.46],
			[3.6, -3.36],
		],
		72,
		gold,
	);
}

/** Where the snowman stands, in front of the tree */
export const SNOWMAN: Vec3 = [1.2, groundAt(1.2, 2.72), 2.72];

function snowman(m: Mesh) {
	const [x, y, z] = SNOWMAN;
	const turn = 0.42;
	const up = (h: number) => placeAt(x, y + h, z, turn);
	const look = { color: SNOW, kind: KIND.snowman };
	const [coal, carrot] = [hex(0x15151a), hex(0xff7a1f)];
	m.ball(0.17, 1, up(0.13), look, [SNOW]);
	m.ball(0.125, 1, up(0.36), look, [SNOW]);
	m.ball(0.09, 1, up(0.54), look, [SNOW]);
	const place = up(0);
	for (const [px, py, pz] of [
		[-0.032, 0.565, 0.082],
		[0.032, 0.565, 0.082],
		[0, 0.4, 0.118],
		[0, 0.33, 0.12],
	]) {
		const s = 0.013;
		m.box([px - s, py - s, pz - s], [px + s, py + s, pz + s], place, { ...look, color: coal });
	}
	m.box([-0.012, 0.525, 0.08], [0.012, 0.548, 0.19], up(0), { ...look, color: carrot });
	m.box([-0.1, 0.61, -0.1], [0.1, 0.63, 0.1], up(0), { ...look, color: coal });
	m.box([-0.065, 0.63, -0.065], [0.065, 0.76, 0.065], up(0), { ...look, color: coal });
}

function eggs(m: Mesh) {
	const paint = [0xff5a7a, 0xffd23d, 0x4ad0ff, 0xffffff, 0x8f6bff, 0xffd23d, 0x5fe08a].map(hex);
	EGGS.forEach(({ at }, i) => {
		const bands = [0, 1, 2, 1, 0].map((n) => paint[(n + i) % paint.length]);
		const look = { color: paint[0], kind: KIND.egg, house: i };
		m.ball(0.1, 1.3, placeAt(at[0], at[1], at[2]), look, bands);
	});
}

export function buildScene(): Float32Array {
	const m = createMesh();
	const spots = houseSpots();
	ground(m);
	base(m);
	spots.forEach((spot, i) => house(m, spot, i));
	for (let i = 0; i < 60; i++) {
		const a = i * 2.39996;
		const r = 1.75 + ((i * 0.37) % 1) * 2.75;
		const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
		if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 0.72)) continue;
		if (Math.hypot(SNOWMAN[0] - x, SNOWMAN[2] - z) < 0.6) continue;
		if (EGGS.some(({ at }) => Math.hypot(at[0] - x, at[2] - z) < 0.42)) continue;
		const size = 0.55 + ((i * 0.71) % 1) * 0.4;
		fir(m, placeAt(x, groundAt(x, z) - 0.04, z, a, size), a);
	}
	bigTree(m);
	star(m);
	snowman(m);
	eggs(m);
	return m.build();
}
