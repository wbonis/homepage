import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	createObstacles,
	cruise,
	fly,
	passes,
	type Plane,
	turnTo,
} from '../src/silvester/fly/flight.ts';
import { land } from '../src/silvester/fly/land.ts';
import { ringsFrom, ROUTE, RINGS, routeAt } from '../src/silvester/fly/route.ts';
import { buildTown } from '../src/silvester/fly/town.ts';

const town = buildTown();
const hit = createObstacles(town);
const start: Plane = { at: [600, 60, 900], yaw: 0, pitch: 0, roll: 0, speed: 60 };

test('the autopilot flies through all rings and never through a house', () => {
	let t = 0;
	let plane = cruise(t, 0).plane;
	const open = new Set(RINGS);
	for (let i = 0; i < 60 * 400 && !(open.size === 0 && t < 0.1); i++) {
		const next = cruise(t, 1 / 60);
		for (const r of open) if (passes(plane.at, next.plane.at, r)) open.delete(r);
		const wall = hit(next.plane.at, 6);
		assert.equal(wall, undefined, `at ${next.plane.at.map(Math.round)} after ${t.toFixed(2)}`);
		assert.ok(next.plane.at[1] > 5);
		[t, plane] = [next.t, next.plane];
	}
	assert.equal(open.size, 0);
});

test('nobody can crash: any steering stays above ground, out of houses and in the area', () => {
	for (const seed of [1, 2, 3, 4]) {
		let plane: Plane = { ...start, at: routeAt((ROUTE.length / 4) * (seed - 1)), yaw: seed };
		let inside = 0;
		for (let i = 0; i < 60 * 120; i++) {
			const k = Math.floor(i / 90) * 12.9898 + seed * 78.233;
			const input = { x: Math.sin(k * 3), y: Math.sin(k * 7) - 0.3, boost: Math.sin(k) > 0 };
			plane = fly(plane, input, 1 / 60, hit).plane;
			assert.ok(plane.at.every(Number.isFinite));
			assert.ok(plane.at[1] >= (land(plane.at[0], plane.at[2]) < 0 ? 2 : 4.9));
			assert.ok(Math.abs(plane.at[2]) < 2600 && plane.at[0] > -3000 && plane.at[0] < 2200);
			if (hit(plane.at, 1)) inside++;
		}
		assert.ok(inside < 30, `${inside} frames inside a wall`);
	}
});

test('steering right turns right, pulling up climbs', () => {
	let plane = start;
	for (let i = 0; i < 60; i++) plane = fly(plane, { x: 1, y: 1, boost: false }, 1 / 60, hit).plane;
	assert.ok(plane.at[0] > start.at[0] && plane.yaw > 0.3 && plane.at[1] > start.at[1] + 5);
});

test('houses stand on land, not in the bay', () => {
	for (const b of town.filter((b) => b.kind < 5 && b.y === 0))
		assert.ok(land(b.x, b.z) > 0, `house in the water at ${Math.round(b.x)}/${Math.round(b.z)}`);
});

test('a player who only uses the arrow keys can collect every wish', () => {
	let { plane } = cruise(0.1, 0);
	let open = ringsFrom(0.1);
	assert.deepEqual(
		[...open].sort((a, b) => a - b),
		[...RINGS.keys()],
	);
	const key = (v: number) => (Math.abs(v) < 0.06 ? 0 : Math.sign(v));
	let seconds = 0;
	for (; open.length && seconds < 420; seconds += 1 / 60) {
		const d = RINGS[open[0]].at.map((v, i) => v - plane.at[i]);
		const flat = Math.hypot(d[0], d[2]);
		const x = key(turnTo(plane.yaw + plane.roll * 0.3, Math.atan2(d[0], -d[2])));
		const y = key(Math.atan2(d[1], flat) - plane.pitch);
		const before = plane.at;
		plane = fly(plane, { x, y, boost: false }, 1 / 60, hit).plane;
		open = open.filter((i) => !passes(before, plane.at, RINGS[i]));
	}
	assert.deepEqual(open, []);
	assert.ok(seconds < 300, `took ${Math.round(seconds)} seconds`);
});
