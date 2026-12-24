import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent.js';
import '@babylonjs/core/Physics/v2/physicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import { Scene } from '@babylonjs/core/scene.js';
import HavokPhysics from '@babylonjs/havok';
import { createMachine, STEPS } from '../src/silvester2026/machine/machine.ts';
import { yearAt } from '../src/silvester2026/machine/course.ts';
import { ridePath } from '../src/silvester2026/machine/ride.ts';

const wasm = readFileSync(
	new URL('../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm', import.meta.url),
);

async function run(frame: number) {
	const havok = await HavokPhysics({ wasmBinary: wasm.buffer as ArrayBuffer });
	const scene = new Scene(new NullEngine());
	scene.enablePhysics(new Vector3(0, -14, 0), new HavokPlugin(true, havok));
	const seen: { step: string; at: number }[] = [];
	let time = 0;
	const machine = createMachine(scene, (step) => seen.push({ step, at: time }));
	const advance = (seconds: number) => {
		for (const end = time + seconds; time < end; time += frame) machine.update(frame);
	};
	advance(1);
	const early = [...seen];
	machine.pop();
	advance(85);
	return { machine, seen, early };
}

for (const fps of [60, 24])
	test(`one tap runs the whole chain at ${fps} frames per second`, async () => {
		const { machine, seen, early } = await run(1 / fps);
		assert.deepEqual(early, [], 'nothing starts by itself');
		assert.deepEqual(
			seen.map((s) => s.step),
			STEPS.slice(1),
		);
		if (process.env.SHOW) console.log(seen.map((s) => `${s.step} ${s.at.toFixed(1)}`).join(', '));
		assert.ok(seen[seen.length - 1].at < 75, 'the old year falls within 75 seconds');
		assert.ok(machine.pins.filter((pin) => machine.lean(pin) < 0.7).length >= 8, 'a good strike');
		const standing = machine.blocks.filter((b) => b.node.position.y > 5).length;
		assert.equal(standing, 0, 'the old year lies on the floor');
		assert.ok(
			machine.blocks.every((b) => Vector3.Distance(b.node.position, new Vector3(...yearAt)) < 90),
		);
	});

test('the track leans into the turn and is level again at the ramp', () => {
	const { points, ups } = ridePath;
	const middle = points.findIndex(([x, y, z]) => x < 98 && y < 3 && z < -15);
	const inward = [-1, 0, 1]; // the turn goes from -z to -x: its middle lies at smaller x, larger z
	const lean = ups![middle].reduce((sum, v, k) => sum + v * inward[k], 0);
	assert.ok(lean > 0.3, `leans ${lean}`);
	assert.deepEqual(ups!.at(-1), [0, 1, 0]);
});
