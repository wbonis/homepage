// The buildings of the coast city. Everything is a rounded block; `kind` picks the facade.
import { random } from '../city.ts';
import { AVENUES, BOULEVARD, CAUSEWAYS, deck, ISLE, land, MAIN } from './land.ts';

export const FACADE = {
	deco: 0,
	condo: 1,
	glass: 2,
	office: 3,
	house: 4,
	ledge: 5,
	concrete: 6,
	neon: 7,
	wood: 8,
	pool: 9,
} as const;

export interface Block {
	x: number;
	/** lower edge */
	y: number;
	z: number;
	w: number;
	h: number;
	d: number;
	kind: number;
	seed: number;
	/** radius of the corners */
	round: number;
	tint: number;
}
type Next = () => number;
export const PIER = { z: 250, from: 415, to: 640 };
export const WHEEL_AT = [655, 39, 250] as const;
export const WHEEL_R = 30;
const DOWNTOWN = [-1370, 40] as const;

const block = (b: Partial<Block> & Pick<Block, 'x' | 'z' | 'w' | 'h' | 'd' | 'kind'>): Block => ({
	y: 0,
	seed: 0.5,
	round: 0.05,
	tint: 0,
	...b,
});

/** A slab around the building on every floor: balconies, or the "eyebrows" of the hotels */
function ledges(b: Block, floor: number, out: number, from = 1): Block[] {
	const count = Math.floor(b.h / floor);
	return Array.from({ length: Math.max(0, count - from) }, (_, i) =>
		block({
			...b,
			y: b.y + (i + from) * floor,
			h: 0.35,
			w: b.w + out * 2,
			d: b.d + out * 2,
			round: b.round + out,
			kind: FACADE.ledge,
		}),
	);
}

/** The little hotels on the beach road, with a fin and neon on top */
function hotel(x: number, z: number, next: Next): Block[] {
	const h = 11 + Math.floor(next() * 4) * 3.4;
	const [seed, tint] = [next(), Math.floor(next() * 8)];
	const body = block({ x, z, w: 27, d: 23, h, kind: FACADE.deco, seed, tint, round: 3.5 });
	const fin = block({ x: x + 13.6, z, w: 3, d: 2.4, h: h + 5, kind: FACADE.ledge, tint, seed });
	const tube = { kind: FACADE.neon, tint: Math.floor(next() * 5), seed };
	return [
		body,
		...ledges(body, 3.4, 0.9),
		fin,
		block({ ...tube, x: x + 15.3, z, y: 4, w: 0.4, d: 0.7, h: h }),
		block({ ...tube, x, z, y: h - 0.7, w: 27.6, d: 23.6, h: 0.35, round: 3.8 }),
		block({ x: x - 4, z, y: h, w: 7, d: 9, h: 2.6, kind: FACADE.concrete }),
	];
}

function condo(x: number, z: number, h: number, next: Next): Block[] {
	const [w, d] = [20 + next() * 10, 24 + next() * 14];
	const round = next() < 0.5 ? 6 : 1;
	const b = block({ x, z, w, d, h, kind: FACADE.condo, seed: next(), round, tint: 7 });
	return [
		b,
		...ledges(b, 3.6, 1.5),
		block({ x, z, y: h, w: w * 0.5, d: d * 0.5, h: 5, kind: FACADE.concrete }),
	];
}

function skyscraperKind(next: Next): number {
	if (next() < 0.62) return FACADE.glass;
	return next() < 0.5 ? FACADE.office : FACADE.condo;
}

function stepsFor(height: number): number {
	if (height > 120) return 3;
	return height > 70 ? 2 : 1;
}

function skyscraper(x: number, z: number, size: number, h: number, next: Next): Block[] {
	const kind = skyscraperKind(next);
	const look = { kind, seed: next(), tint: Math.floor(next() * 4), round: next() < 0.4 ? 9 : 0.6 };
	const steps = stepsFor(h);
	const parts = Array.from({ length: steps }, (_, i) => {
		const s = size * (1 - i * 0.2);
		const [y, top] = [i ? h * (0.35 + i * 0.25) : 0, i === steps - 1 ? h : h * (0.6 + i * 0.25)];
		return block({
			...look,
			x,
			z,
			y,
			w: s,
			d: s * 0.92,
			h: top - y,
			round: Math.min(look.round, s / 3),
		});
	});
	const s = size * (1 - (steps - 1) * 0.2);
	const crown = block({
		x,
		z,
		y: h,
		w: s + 0.8,
		d: s * 0.92 + 0.8,
		h: 1.2,
		kind: FACADE.neon,
		tint: Math.floor(next() * 5),
		round: parts[0].round,
	});
	const mast = block({ x, z, y: h, w: 1, d: 1, h: h * 0.16, kind: FACADE.concrete });
	return [...parts, ...(h > 95 ? [crown, mast] : [])];
}

function isleBlock(z: number, next: Next): Block[] {
	const north = z < -1050;
	const front = north
		? condo(292, z, 62 + next() * 55, next)
		: [-32, 0, 32].flatMap((dz) => hotel(302, z + dz, next));
	const inner = [115, 205].flatMap((x) =>
		[-24, 24].flatMap((dz) => {
			const [h, seed] = [6 + next() * next() * 22, next()];
			const look = { seed, tint: Math.floor(next() * 8), round: next() < 0.3 ? 3 : 0.3 };
			const kind = h < 9 ? FACADE.house : FACADE.deco;
			const at = { x: x + next() * 6 - 3, z: z + dz };
			return [
				block({ ...at, ...look, kind, h, w: 44 + next() * 16, d: 26 + next() * 8 }),
				block({ x: at.x + 8, z: at.z, y: h, w: 6, d: 5, h: 2, kind: FACADE.concrete }),
			];
		}),
	);
	const pool = block({ x: 272, z: z + 5, w: 9, d: 40, h: 0.4, kind: FACADE.pool, round: 4 });
	const west = next() < 0.45 ? condo(36, z, 28 + next() * 34, next) : [];
	return [...front, ...inner, pool, ...west];
}

function mainBlock(x: number, z: number, next: Next): Block[] {
	const far = Math.hypot((x - DOWNTOWN[0]) / 330, (z - DOWNTOWN[1]) / 480);
	const height = 250 * Math.exp(-far * far);
	const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => [i, j] as const));
	return corners.flatMap(([i, j]) => {
		const [px, dz] = [x + i * 25, j * 25];
		// the boulevard is wider: move the houses beside it back
		const gap = Math.abs(z + dz - BOULEVARD.z);
		const pz = z + dz + (gap < 50 ? Math.sign(z + dz - BOULEVARD.z) * 12 : 0);
		const h = height * (0.45 + next() * 0.75);
		if (h > 34) return skyscraper(px, pz, 28 + next() * 8, h, next);
		if (next() < 0.25) return [];
		const look = { seed: next(), tint: Math.floor(next() * 8), h: 5 + next() * 9 };
		return [
			block({
				...look,
				x: px,
				z: pz,
				w: 20 + next() * 16,
				d: 18 + next() * 14,
				kind: FACADE.house,
				round: 0.2,
			}),
		];
	});
}

function causeway(z: number): Block[] {
	const parts: Block[] = [];
	for (let x = MAIN.shore - 5; x < 25; x += 12) {
		const y = deck(x + 6);
		parts.push(block({ x: x + 6, z, y: y - 1.6, w: 12.4, d: 19, h: 1.6, kind: FACADE.concrete }));
		for (const side of [-1, 1])
			parts.push(
				block({
					x: x + 6,
					z: z + side * 9.3,
					y,
					w: 12.4,
					d: 0.4,
					h: 1,
					kind: FACADE.ledge,
					tint: 7,
				}),
			);
	}
	for (let x = MAIN.shore + 40; x < 0; x += 72)
		for (const side of [-1, 1])
			parts.push(
				block({
					x,
					z: z + side * 6,
					w: 3,
					d: 3,
					h: deck(x) - 1,
					kind: FACADE.concrete,
					round: 1.4,
				}),
			);
	return parts;
}

function beach(next: Next): Block[] {
	const parts = [
		block({
			x: (PIER.from + PIER.to) / 2,
			z: PIER.z,
			y: 5,
			w: PIER.to - PIER.from,
			d: 16,
			h: 0.8,
			kind: FACADE.wood,
			tint: 9,
		}),
		block({
			x: PIER.to + 15,
			z: PIER.z,
			y: 5,
			w: 62,
			d: 44,
			h: 0.8,
			kind: FACADE.wood,
			tint: 9,
			round: 10,
		}),
	];
	for (let x = PIER.from + 8; x < PIER.to + 40; x += 18)
		for (const side of [-1, 1])
			parts.push(
				block({ x, z: PIER.z + side * 6, w: 0.9, d: 0.9, h: 5, kind: FACADE.wood, tint: 9 }),
			);
	// lifeguard huts, every one in its own color
	for (let z = -1650; z < 1700; z += 260) {
		const tint = Math.floor(next() * 7);
		const x = 385;
		parts.push(
			block({ x, z, y: 2.2, w: 4, d: 4, h: 2.6, kind: FACADE.wood, tint }),
			block({ x, z, y: 4.8, w: 5.6, d: 5.6, h: 0.4, kind: FACADE.wood, tint: (tint + 3) % 7 }),
			block({ x, z, w: 2.6, d: 2.6, h: 2.2, kind: FACADE.wood, tint: 7 }),
		);
	}
	return parts;
}

export function buildTown(): Block[] {
	const next = random(1987);
	const out: Block[] = [...CAUSEWAYS.flatMap(causeway), ...beach(next)];
	for (let z = -1800; z <= 1800; z += ISLE.street.every) out.push(...isleBlock(z, next));
	for (let i = 0; i < 12; i++)
		for (let k = -15; k < 15; k++) {
			const [x, z] = [MAIN.x - 60 - i * MAIN.every, MAIN.z + 60 + k * MAIN.every];
			// the television tower and the church of the night stand here
			if (Math.hypot(x + 1390, z - 430) < 40 || Math.hypot(x + 1030, z - 310) < 40) continue;
			if (land(x + 45, z) > 5) out.push(...mainBlock(x, z, next));
		}
	return out;
}

export { AVENUES };
