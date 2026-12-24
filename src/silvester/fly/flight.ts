// How the seaplane flies: easy, forgiving, impossible to crash. Yaw 0 looks north (-z), turning
// right makes it larger. Nothing here knows about the screen.
import type { Vec3 } from '../../greetings/mat.ts';
import { deck, land } from './land.ts';
import { RING_R, type Ring, routeAt, ROUTE } from './route.ts';
import type { Block } from './town.ts';

export interface Plane {
	at: Vec3;
	yaw: number;
	pitch: number;
	roll: number;
	speed: number;
}
export interface Input {
	/** -1 left .. 1 right */
	x: number;
	/** -1 down .. 1 up */
	y: number;
	boost: boolean;
}
export type Bump = 'none' | 'wall' | 'border' | 'water';

export const CRUISE = 60;
const BOOST = 125;
const REACH = 7;
const CEILING = 480;
export const BORDER = { west: -2300, east: 1500, half: 1950 };
const CELL = 60;

export const heading = (p: Pick<Plane, 'yaw' | 'pitch'>): Vec3 => [
	Math.sin(p.yaw) * Math.cos(p.pitch),
	Math.sin(p.pitch),
	-Math.cos(p.yaw) * Math.cos(p.pitch),
];
const ease = (from: number, to: number, rate: number, dt: number) =>
	from + (to - from) * (1 - Math.exp(-rate * dt));
export const turnTo = (from: number, to: number) =>
	((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

/** Finds the blocks around a point without asking all of them */
export function createObstacles(blocks: readonly Block[]) {
	const cells = new Map<string, Block[]>();
	const range = (c: number, size: number) => {
		const [a, b] = [c - size / 2 - REACH, c + size / 2 + REACH].map((v) => Math.floor(v / CELL));
		return Array.from({ length: b - a + 1 }, (_, i) => a + i);
	};
	for (const b of blocks)
		for (const i of range(b.x, b.w))
			for (const k of range(b.z, b.d)) {
				const key = `${i}/${k}`;
				cells.set(key, [...(cells.get(key) ?? []), b]);
			}
	/** The block that a ball of `reach` meters touches */
	return ([x, y, z]: Vec3, reach = REACH) =>
		cells
			.get(`${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`)
			?.find(
				(b) =>
					Math.abs(x - b.x) < b.w / 2 + reach &&
					Math.abs(z - b.z) < b.d / 2 + reach &&
					y > b.y - reach * 0.5 &&
					y < b.y + b.h + reach * 0.5,
			);
}
export type Obstacles = ReturnType<typeof createObstacles>;

/** Out of the block by the shortest way: over the roof, or back along the wall */
function pushOut([x, y, z]: Vec3, b: Block): { at: Vec3; side: 'x' | 'z' | 'y' } {
	const [dx, dz] = [x - b.x, z - b.z];
	const outX = b.w / 2 + REACH - Math.abs(dx);
	const outZ = b.d / 2 + REACH - Math.abs(dz);
	const up = b.y + b.h + REACH * 0.5 - y;
	const down = y - (b.y - REACH * 0.5);
	const least = Math.min(outX, outZ, up, b.y > 8 ? down : Infinity);
	if (least === up) return { at: [x, y + up, z], side: 'y' };
	if (least === outX) return { at: [x + Math.sign(dx || 1) * outX, y, z], side: 'x' };
	if (least === outZ) return { at: [x, y, z + Math.sign(dz || 1) * outZ], side: 'z' };
	return { at: [x, y - down, z], side: 'y' };
}

const outside = ([x, , z]: Vec3) => x < BORDER.west || x > BORDER.east || Math.abs(z) > BORDER.half;

/** The direction along a wall that is closest to the course */
function alongWall(side: 'x' | 'z', yaw: number): number {
	if (side === 'x') return Math.cos(yaw) > 0 ? 0 : Math.PI;
	return Math.sin(yaw) > 0 ? Math.PI / 2 : -Math.PI / 2;
}

export function fly(p: Plane, input: Input, dt: number, hit: Obstacles) {
	let bump: Bump = 'none';
	let steer = input.x;
	if (outside(p.at)) {
		// a gentle hand turns the plane back to the bay
		const home = Math.atan2(-400 - p.at[0], p.at[2]);
		steer = Math.max(-1, Math.min(1, turnTo(p.yaw, home) * 1.6));
		bump = 'border';
	}
	const speed = ease(p.speed, input.boost ? BOOST : CRUISE, 1.1, dt);
	const roll = ease(p.roll, steer * 1.05, 3.2, dt);
	const pitch = ease(p.pitch, input.y * 0.62, 2.6, dt);
	let yaw = p.yaw + (roll / 1.05) * 0.95 * dt;
	const dir = heading({ yaw, pitch });
	let at: Vec3 = [
		p.at[0] + dir[0] * speed * dt,
		p.at[1] + dir[1] * speed * dt,
		p.at[2] + dir[2] * speed * dt,
	];
	const wall = hit(at);
	if (wall) {
		const out = pushOut(at, wall);
		at = out.at;
		// slide along the wall instead of stopping
		if (out.side !== 'y') {
			bump = 'wall';
			yaw += turnTo(yaw, alongWall(out.side, yaw)) * Math.min(1, dt * 9);
		}
	}
	const wet = land(at[0], at[2]) < 0;
	const low = wet ? 2.1 : 5;
	if (at[1] < low + 0.4 && wet && bump === 'none') bump = 'water';
	at = [at[0], Math.min(CEILING, Math.max(low, at[1])), at[2]];
	const plane: Plane = { at, yaw, pitch: at[1] <= low ? Math.max(0, pitch) : pitch, roll, speed };
	return { plane, bump };
}

/** Did the way from a to b lead through the ring? Forgiving at the edge. */
export function passes(a: Vec3, b: Vec3, r: Ring): boolean {
	const ab = b.map((v, i) => v - a[i]);
	const len = ab.reduce((s, v) => s + v * v, 0) || 1;
	const t = Math.min(1, Math.max(0, ab.reduce((s, v, i) => s + v * (r.at[i] - a[i]), 0) / len));
	return Math.hypot(...a.map((v, i) => v + ab[i] * t - r.at[i])) < RING_R * 1.25;
}

/** The autopilot: `t` on the route, moved on by the length flown */
export function cruise(t: number, dt: number) {
	const here = routeAt(t);
	const ahead = routeAt(t + 0.02);
	const pace = Math.hypot(...ahead.map((v, i) => v - here[i])) / 0.02;
	const next = (t + (CRUISE * 0.8 * dt) / Math.max(1, pace)) % ROUTE.length;
	const [a, b, c] = [routeAt(next), routeAt(next + 0.03), routeAt(next + 0.25)];
	const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	const yaw = Math.atan2(dx, -dz);
	const later = Math.atan2(c[0] - a[0], -(c[2] - a[2]));
	const plane: Plane = {
		at: a,
		yaw,
		pitch: Math.atan2(dy, Math.hypot(dx, dz)),
		roll: Math.max(-0.8, Math.min(0.8, turnTo(yaw, later) * 2.2)),
		speed: CRUISE,
	};
	return { t: next, plane };
}

export { deck };
