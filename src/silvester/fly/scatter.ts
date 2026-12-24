// What stands and drives around in the coast city: palms, trees, umbrellas, cars, boats.
// Instances are eight floats: x, y, z, yaw, scale, color.
import type { Vec3 } from '../../greetings/mat.ts';
import { random } from '../city.ts';
import { AVENUES, CAUSEWAYS, deck, ISLE, KEYS, land, MAIN } from './land.ts';
import type { Obstacles } from './flight.ts';

const COLORS: readonly Vec3[] = [
	[0.85, 0.1, 0.25],
	[0.03, 0.5, 0.55],
	[0.95, 0.6, 0.12],
	[0.9, 0.88, 0.84],
	[0.95, 0.35, 0.55],
	[0.12, 0.2, 0.5],
	[0.08, 0.09, 0.1],
];
const color = (n: number) => COLORS[Math.floor(n * COLORS.length)];

/** x, z, height, seed of every palm */
export function plantPalms(hit: Obstacles, share: number): Float32Array {
	const next = random(77);
	const spots: number[][] = [];
	const plant = (x: number, z: number, low = 8) => {
		if (next() > share || land(x, z) < 3 || hit([x, 3, z], 1)) return;
		spots.push([x, z, low + next() * 6, next()]);
	};
	for (let z = -1790; z < 1790; z += 13) {
		// beach road on both sides, not on the crossings
		if (Math.abs(((z + 1950) % 100) - 0) < 10) continue;
		plant(325, z, 9);
		plant(345.5, z + 4, 10);
		if (next() < 0.4) plant(356 + next() * 14, z + next() * 12, 7);
		if (next() < 0.5) plant(AVENUES[Math.floor(next() * 3)] + 9.5, z);
		if (next() < 0.5) plant(14 + next() * 8, z);
	}
	for (let z = -1700; z < 1700; z += 14) plant(MAIN.shore - 16 + next() * 5, z, 9);
	for (let x = -1000; x > -1700; x -= 15)
		for (const side of [-1, 1]) plant(x, MAIN.z + side * 18, 9);
	for (const [kx, kz, r] of KEYS)
		for (let i = 0; i < 34; i++) {
			const [a, q] = [next() * Math.PI * 2, r * Math.sqrt(next()) * 0.92];
			plant(kx + Math.cos(a) * q, kz + Math.sin(a) * q);
		}
	return new Float32Array(spots.flat());
}

export function plantTrees(hit: Obstacles, share: number): Float32Array {
	const next = random(4711);
	const out: number[] = [];
	const plant = (x: number, z: number) => {
		if (next() > share || land(x, z) < 8 || hit([x, 3, z], 3)) return;
		out.push(x, 0, z, next() * 6, 0.8 + next() * 0.9, 0, 0, 0);
	};
	for (const [kx, kz, r] of KEYS)
		for (let i = 0; i < 55; i++) {
			const [a, q] = [next() * Math.PI * 2, r * Math.sqrt(next()) * 0.7];
			plant(kx + Math.cos(a) * q, kz + Math.sin(a) * q);
		}
	for (let i = 0; i < 2600; i++) {
		// inside the blocks, away from the streets
		const [bx, bz] = [Math.floor(next() * 11), Math.floor(next() * 30) - 15];
		plant(
			MAIN.x - 60 - bx * 120 + (next() - 0.5) * 92,
			MAIN.z + 60 + bz * 120 + (next() - 0.5) * 92,
		);
	}
	for (let i = 0; i < 500; i++)
		plant([115, 205, 40][i % 3] + (next() - 0.5) * 66, (next() - 0.5) * 3500);
	return new Float32Array(out);
}

export function plantUmbrellas(share: number): Float32Array {
	const next = random(12);
	const out: number[] = [];
	for (let i = 0; i < 620 * share; i++) {
		const [x, z] = [374 + next() * 40, (next() - 0.5) * 3400];
		if (land(x, z) < 12 || Math.abs(z - 250) < 14) continue;
		out.push(x, 0, z, next() * 6, 0.9 + next() * 0.3, ...color(next() * 0.8));
	}
	return new Float32Array(out);
}

interface Lane {
	from: Vec3;
	dir: readonly [number, number];
	length: number;
	speed: number;
	phase: number;
	color: Vec3;
	bridge: boolean;
}

export function createTraffic(count: number) {
	const next = random(99);
	const lane = (): Lane => {
		const way = next() < 0.5 ? 1 : -1;
		const base = { speed: 11 + next() * 9, phase: next() * 4000, color: color(next()) };
		const roll = next();
		if (roll < 0.24) {
			const z = CAUSEWAYS[Math.floor(next() * 2)] + way * 4;
			const from: Vec3 = [way > 0 ? MAIN.shore : 10, 0, z];
			return { ...base, speed: 22, from, dir: [way, 0], length: 960, bridge: true };
		}
		if (roll < 0.7) {
			const x = AVENUES[next() < 0.45 ? 3 : Math.floor(next() * 3)] - way * 3.2;
			return { ...base, from: [x, 0, -way * 1750], dir: [0, way], length: 3500, bridge: false };
		}
		if (roll < 0.85) {
			const x = MAIN.x - Math.floor(next() * 7) * 120 - way * 3.4;
			return { ...base, from: [x, 0, -way * 1700], dir: [0, way], length: 3400, bridge: false };
		}
		const z = MAIN.z + (next() < 0.5 ? 0 : Math.floor(next() * 12 - 6) * 120) + way * 4;
		return {
			...base,
			from: [way > 0 ? -2250 : MAIN.x, 0, z],
			dir: [way, 0],
			length: 1280,
			bridge: false,
		};
	};
	const lanes = Array.from({ length: count }, lane);
	const data = new Float32Array(count * 8);
	return (time: number) => {
		lanes.forEach((l, i) => {
			const way = (l.phase + time * l.speed) % l.length;
			const x = l.from[0] + l.dir[0] * way;
			const yaw = Math.atan2(l.dir[0], -l.dir[1]);
			data.set(
				[x, l.bridge ? deck(x) : 0, l.from[2] + l.dir[1] * way, yaw, 1.15, ...l.color],
				i * 8,
			);
		});
		return data;
	};
}

/** Boats on long ovals in bay and sea: center, half axes, speed, size */
const TOURS = [
	[-250, -80, 90, 330, 9, 1.4],
	[-640, 250, 80, 210, 12, 1],
	[-760, -620, 90, 240, 8, 2.2],
	[-250, 650, 120, 160, 14, 0.8],
	[620, -300, 90, 700, 13, 1.2],
	[760, 500, 120, 500, 10, 2.6],
	[560, -900, 50, 500, 17, 0.7],
	[-800, 1150, 70, 260, 11, 1.2],
] as const;

export function createBoats() {
	const data = new Float32Array(TOURS.length * 8);
	return (time: number) => {
		TOURS.forEach(([cx, cz, a, b, speed, size], i) => {
			const t = (time * speed) / ((a + b) / 2) + i * 1.7;
			const [x, z] = [cx + Math.cos(t) * a, cz + Math.sin(t) * b];
			const yaw = Math.atan2(-Math.sin(t) * a, -Math.cos(t) * b);
			const bob = Math.sin(time * 1.4 + i) * 0.12;
			data.set([x, bob, z, yaw, size, ...COLORS[i % 5]], i * 8);
		});
		return data;
	};
}

export { ISLE };
