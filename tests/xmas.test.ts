// Tests for the pure logic of the snow globe village (src/xmas/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAGS } from '../src/xmas/gags.ts';
import { GLOBE_R, groundAt, HOUSES, houseSpots } from '../src/xmas/layout.ts';
import { createShakeMeter } from '../src/xmas/shake.ts';
import { createSnow } from '../src/xmas/snow.ts';
import { createVillage } from '../src/xmas/village.ts';
import { parseChords, parseNotes } from '../src/greetings/notation.ts';
import { arrange, TUNES } from '../src/xmas/tunes.ts';
import { PITCH, TAN, viewFrom } from '../src/xmas/camera.ts';
import { createBasket, EGGS } from '../src/xmas/eggs.ts';
import type { Vec3 } from '../src/greetings/mat.ts';
import { KIND } from '../src/xmas/mesh.ts';
import { castRay } from '../src/xmas/ray.ts';
import { buildScene } from '../src/xmas/scene.ts';

const reply = (data: unknown, status = 200) =>
	new Response(JSON.stringify({ success: status === 200, data }), { status });
const memory = () => {
	const map = new Map<string, string>();
	return {
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v),
	};
};

test('a resting phone is no shake, a shaken one is, and it calms down again', () => {
	const meter = createShakeMeter();
	for (let i = 0; i < 60; i++) meter.push(0.1, 9.81, 0.2);
	assert.ok(meter.energy < 0.05);
	for (let i = 0; i < 20; i++) meter.push(i % 2 ? 18 : -18, 9.81, 0);
	assert.ok(meter.energy > 0.6);
	assert.ok(meter.energy <= 1);
	for (let i = 0; i < 480; i++) meter.step(1 / 60);
	assert.ok(meter.energy < 0.05);
});

test('snow stays inside the glass and above the ground, even in a long storm', () => {
	const snow = createSnow(300);
	for (let i = 0; i < 900; i++) snow.step(1 / 30, i < 600 ? 1 : 0);
	for (let i = 0; i < 300; i++) {
		const [x, y, z] = snow.positions.subarray(i * 3, i * 3 + 3);
		assert.ok(Math.hypot(x, y, z) <= GLOBE_R, `flake ${i} outside`);
		assert.ok(y >= groundAt(x, z) - 0.05, `flake ${i} below ground`);
	}
});

test('23 houses inside the glass, not on top of each other, one gag each', () => {
	const spots = houseSpots();
	assert.equal(spots.length, HOUSES);
	assert.equal(GAGS.length, HOUSES);
	assert.equal(new Set(GAGS.map((g) => g.text)).size, HOUSES);
	for (const [i, a] of spots.entries()) {
		assert.ok(Math.hypot(a.x, a.y + 1.4, a.z) + 0.4 < GLOBE_R, `house ${i}`);
		for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.95);
	}
});

test('melody and chords of every tune are equally long, all notes playable', () => {
	const beats = (list: { beats: number }[]) => list.reduce((sum, n) => sum + n.beats, 0);
	for (const [name, tune] of Object.entries(TUNES)) {
		assert.equal(beats(parseNotes(tune.notes)), beats(parseChords(tune.chords)), name);
		for (const e of arrange(tune).events)
			assert.ok(
				e.beats > 0 && e.level > 0 && (e.voice === 'bells' || (e.freq > 25 && e.freq < 4000)),
			);
	}
});

test('upside down the snow falls into the dome, turned back it returns to the ground', () => {
	const snow = createSnow(300);
	const height = () => {
		let sum = 0;
		for (let i = 0; i < 300; i++) sum += snow.positions[i * 3 + 1];
		return sum / 300;
	};
	for (let i = 0; i < 300; i++) snow.step(1 / 30, 0, [0, 1, 0]);
	assert.ok(height() > 3, `mean height ${height()}`);
	for (let i = 0; i < 300; i++) snow.step(1 / 30, 0, [0, -1, 0]);
	assert.ok(height() < 0, `mean height ${height()}`);
});

test('every egg is hidden at first and can be found by turning the globe', () => {
	const scene = buildScene();
	const visible = (egg: Vec3, yaw: number, pitch: number) => {
		const { eye } = viewFrom([0, -0.35, 0], yaw, pitch, 7.4 / TAN, 1.6);
		const hit = castRay(scene, eye, [egg[0] - eye[0], egg[1] - eye[1], egg[2] - eye[2]], KIND.egg);
		return !hit || hit.t > 0.985;
	};
	const turns = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
	for (const [i, { at }] of EGGS.entries()) {
		assert.equal(visible(at, 0.2, PITCH), false, `egg ${i} is in plain sight`);
		const views = turns.flatMap((yaw) =>
			[-1.2, 0.1, PITCH, 0.9, 1.4].map((p) => visible(at, yaw, p)),
		);
		assert.ok(views.filter(Boolean).length >= 3, `egg ${i} cannot be found`);
	}
});

test('the basket keeps eggs, counts none twice and ignores rubbish', () => {
	const storage = memory();
	const basket = createBasket(storage);
	assert.equal(basket.add(3), true);
	assert.equal(basket.add(3), false);
	assert.deepEqual([...createBasket(storage).found], [3]);
	storage.setItem('xmas-eggs', '1,99,x,-2');
	assert.deepEqual([...createBasket(storage).found], [1]);
	EGGS.forEach((_, i) => basket.add(i));
	assert.equal(basket.full, true);
});

test('own light: remembered, sent with one stable id, star at 23', async () => {
	const storage = memory();
	const bodies: { id: string; house?: number }[] = [];
	const fetcher = async (_url: string, init?: RequestInit) => {
		if (!init?.body) return reply({ houses: [1], lanterns: 0 });
		bodies.push(JSON.parse(String(init.body)));
		return reply({ house: 22, full: false, houses: [...Array(23).keys()], lanterns: 0 });
	};
	const v = createVillage({ fetcher, storage });
	await v.refresh();
	assert.deepEqual([...v.state.lit], [1]);
	assert.equal(v.state.star, false);
	await v.light(22);
	assert.equal(v.state.mine, 22);
	assert.equal(v.state.star, true);
	const again = createVillage({ fetcher, storage });
	assert.equal(again.state.mine, 22);
	await again.light();
	assert.equal(bodies[0].id, bodies[1].id);
});

test('server down or blocked storage: the own light still burns, marked as local', async () => {
	const fetcher = async () => {
		throw new Error('offline');
	};
	const storage = {
		getItem: () => {
			throw new Error('blocked');
		},
		setItem: () => {
			throw new Error('blocked');
		},
	};
	const v = createVillage({ fetcher, storage });
	await v.refresh();
	await v.light(4);
	assert.deepEqual([...v.state.lit], [4]);
	assert.equal(v.state.mine, 4);
	assert.equal(v.state.shared, false);
});

test('a broken answer from the server changes nothing', async () => {
	const v = createVillage({
		fetcher: async () => reply({ houses: 'x', lanterns: -1 }),
		storage: memory(),
	});
	await v.refresh();
	assert.equal(v.state.lit.size, 0);
	assert.equal(v.state.lanterns, 0);
});
