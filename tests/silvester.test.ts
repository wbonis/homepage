import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChords, parseNotes } from '../src/greetings/notation.ts';
import { arrange, CHORDS, LENGTH, MELODY, STYLES } from '../src/silvester/arrange.ts';
import { buildCity, FLOATS, scatter } from '../src/silvester/city.ts';
import { ERAS, layout, views } from '../src/silvester/timeline.ts';

const VH = 800;

test('at every scroll position the visible eras cover the screen exactly once', () => {
	const { tops, total } = layout(VH);
	assert.equal(tops.length, ERAS.length);
	for (let y = 0; y <= total - VH; y += 37) {
		const seen = views(y, VH);
		assert.ok(seen.length === 1 || seen.length === 2, `${seen.length} eras at ${y}`);
		assert.equal(seen[0].from, 0);
		assert.equal(seen.at(-1)?.to, VH);
		if (seen[1]) assert.equal(seen[0].to, seen[1].from);
	}
});

test('the page starts in the first era and ends with the finished finale', () => {
	const { total } = layout(VH);
	assert.deepEqual(views(0, VH), [{ era: 0, from: 0, to: VH, progress: 0 }]);
	assert.deepEqual(views(total - VH, VH), [{ era: ERAS.length - 1, from: 0, to: VH, progress: 1 }]);
	// rubber banding on phones scrolls past both ends
	assert.equal(views(-90, VH)[0].era, 0);
	assert.equal(views(total + 90, VH)[0].progress, 1);
});

test('melody and chords are equally long, every era plays them with playable notes', () => {
	const beats = (list: { beats: number }[]) => list.reduce((sum, n) => sum + n.beats, 0);
	const length = beats(parseNotes(MELODY));
	assert.equal(length, LENGTH);
	assert.equal(length, beats(parseChords(CHORDS)));
	for (const style of STYLES) {
		const events = arrange(style);
		assert.ok(events.length > 40);
		for (const e of events) {
			assert.ok(e.at >= 0 && e.at < length && e.beats > 0, style);
			assert.ok(e.freq === 0 || (e.freq > 25 && e.freq < 5000), `${style} ${e.voice} ${e.freq}`);
		}
	}
});

test('the city grows with the eras and leaves whole triangles', () => {
	const city = buildCity();
	assert.equal(city.mesh.length % (FLOATS * 3), 0);
	assert.ok(city.mesh.every(Number.isFinite));
	const births = city.buildings.map((b) => b.birth);
	for (const era of [0, 1, 2, 3, 4]) assert.ok(births.includes(era), `nothing new in era ${era}`);
});

test('sparks start on the city, none of them under water', () => {
	const points = scatter(buildCity(), 3000);
	assert.equal(points.length, 9000);
	for (let i = 0; i < 3000; i++) {
		assert.ok(points[i * 3 + 1] >= 0);
		assert.ok(Math.abs(points[i * 3]) < 140);
	}
});
