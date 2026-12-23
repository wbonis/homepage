// Tests for the shared Christmas village (server/src/xmas-store.ts, xmas-handler.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createXmasHandler } from '../src/xmas-handler.ts';
import { HOUSES, openVillage } from '../src/xmas-store.ts';
import type { Logger } from '../src/log.ts';

const quiet: Logger = { info() {}, warn() {}, error() {} };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('one light per visitor, a taken house gives the next free one', () => {
	const v = openVillage(undefined);
	assert.deepEqual(v.light(id(1), 5), { house: 5, full: false });
	assert.deepEqual(v.light(id(1), 9), { house: 5, full: false });
	assert.deepEqual(v.light(id(2), 5), { house: 0, full: false });
	assert.deepEqual(v.view(), { houses: [0, 5], lanterns: 0 });
});

test('after the last house every new visitor sends up a lantern, up to the cap', () => {
	const v = openVillage(undefined, HOUSES + 2);
	for (let n = 0; n < HOUSES; n++) assert.notEqual(v.light(id(n)).house, null);
	assert.deepEqual(v.light(id(100), 3), { house: null, full: false });
	assert.deepEqual(v.light(id(101)), { house: null, full: false });
	assert.deepEqual(v.light(id(102)), { house: null, full: true });
	assert.equal(v.view().houses.length, HOUSES);
	assert.equal(v.view().lanterns, 2);
});

test('lights survive a restart, and two processes share one village', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'xmas-'));
	try {
		const a = openVillage(join(dir, 'data'));
		const b = openVillage(join(dir, 'data'));
		a.light(id(1), 7);
		assert.deepEqual(b.light(id(2), 7), { house: 0, full: false });
		a.close();
		b.close();
		const c = openVillage(join(dir, 'data'));
		assert.deepEqual(c.view().houses, [0, 7]);
		c.close();
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

function setup(env: Record<string, string> = {}) {
	return createXmasHandler({
		env: () => ({ CLIENT_IP_HEADER: 'socket', ...env }),
		dev: false,
		log: quiet,
	});
}
const post = (body: unknown, headers: Record<string, string> = {}) =>
	new Request('http://localhost/api/xmas/light', {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: typeof body === 'string' ? body : JSON.stringify(body),
	});

test('POST lights a house, GET shows it, nothing is cached', async () => {
	const h = setup();
	const res = await h.light(post({ id: id(1), house: 3 }), '192.0.2.1');
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), {
		success: true,
		data: { house: 3, full: false, houses: [3], lanterns: 0 },
	});
	const get = await h.village();
	assert.equal(get.headers.get('cache-control'), 'no-store');
	assert.deepEqual(await get.json(), { success: true, data: { houses: [3], lanterns: 0 } });
});

test('bad input, wrong type and other sites are refused', async () => {
	const h = setup();
	const bad = [
		'{',
		'null',
		{},
		{ id: 'x' },
		{ id: id(1), house: HOUSES },
		{ id: id(1), house: -1 },
		{ id: id(1), house: 1.5 },
		{ id: id(1), house: '1' },
	];
	for (const [n, body] of bad.entries())
		assert.equal((await h.light(post(body), `192.0.2.${n + 1}`)).status, 400, JSON.stringify(body));
	const form = post('id=1', { 'content-type': 'text/plain' });
	assert.equal((await h.light(form, '192.0.2.50')).status, 415);
	const cross = post({ id: id(1) }, { 'sec-fetch-site': 'cross-site' });
	assert.equal((await h.light(cross, '192.0.2.51')).status, 403);
	const big = post({ id: id(1), pad: 'x'.repeat(2000) });
	assert.equal((await h.light(big, '192.0.2.52')).status, 413);
	assert.deepEqual((await (await h.village()).json()).data.houses, []);
});

test('rate limit per address; no usable address is refused', async () => {
	const h = setup();
	let last = 0;
	for (let n = 0; n < 21; n++) last = (await h.light(post({ id: id(n) }), '192.0.2.1')).status;
	assert.equal(last, 429);
	assert.equal((await h.light(post({ id: id(50) }), '192.0.2.2')).status, 200);
	assert.equal((await h.light(post({ id: id(51) }), undefined)).status, 503);
});

test('an unusable DATA_DIR answers 503 instead of crashing', async () => {
	const h = setup({ DATA_DIR: '/dev/null/nope' });
	assert.equal((await h.village()).status, 503);
	assert.equal((await h.light(post({ id: id(1) }), '192.0.2.1')).status, 503);
});
