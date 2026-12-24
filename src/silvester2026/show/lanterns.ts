// At the end the photos come back: they rise around the new year like sky lanterns.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { DOMINO } from '../machine/course.ts';
import type { LookMaker } from '../stage/look.ts';

const SIZE = 2;
const TOP = 44;
const SECONDS_APART = 0.55;
const between = (a: number, b: number) => a + Math.random() * (b - a);

export function createLanterns(
	scene: Scene,
	look: LookMaker,
	base: Vector3,
	photos: readonly Material[],
) {
	const [w, h] = [(DOMINO.width - 0.26) * SIZE, (DOMINO.height - 0.5) * SIZE];
	const frame = MeshBuilder.CreatePlane('lantern', { width: w + 0.4, height: h + 0.4 }, scene);
	frame.material = look('lantern', { color: '#ffcf70', glow: '#ffb14a', power: 2.6 });
	const all = photos.map((photo, i) => {
		const back = i ? frame.createInstance(`lantern${i}`) : frame;
		const front = MeshBuilder.CreatePlane(`lantern-photo${i}`, { width: w, height: h }, scene);
		front.material = photo;
		front.parent = back;
		front.position.z = -0.03; // planes face -z, towards their own viewer
		back.setEnabled(false);
		// close ones pass left and right of the number, the others behind it
		const near = i % 3 !== 0;
		const x = near ? (i % 2 ? 1 : -1) * between(17, 33) : between(-34, 34);
		const z = near ? between(-2, 12) : between(-20, -7);
		return {
			back,
			x,
			z,
			speed: between(1.5, 2.3),
			start: i * SECONDS_APART,
			sway: Math.random() * 6,
		};
	});
	let time = -1;
	return {
		meshes: all.flatMap(({ back }) => [back, ...back.getChildMeshes()]),
		start: () => (time = 0),
		update(dt: number) {
			if (time < 0) return;
			time += dt;
			for (const { back, x, z, speed, start, sway } of all) {
				if (time < start) continue;
				back.setEnabled(true);
				const y = ((time - start) * speed) % (TOP + 6);
				back.position.set(base.x + x + Math.sin(time * 0.5 + sway) * 1.2, y - 3, base.z + z);
				// towards the visitor, who stands at +z
				back.rotation.set(
					0,
					Math.PI + Math.sin(time * 0.6 + sway) * 0.35,
					Math.sin(time * 0.8 + sway) * 0.07,
				);
			}
		},
	};
}
