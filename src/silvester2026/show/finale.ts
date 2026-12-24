// After the crash: the new year rises behind the ruins, and the sky joins in.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { BLOCK, blocksOf, yearAt } from '../machine/course.ts';
import type { LookMaker } from '../stage/look.ts';
import type { Play } from '../machine/play.ts';
import type { Kind, Sparks } from './sparks.ts';

const COLORS = [
	[1, 0.3, 0.22],
	[1, 0.72, 0.25],
	[0.35, 0.65, 1],
	[0.95, 0.35, 0.85],
	[0.35, 1, 0.6],
	[1, 0.92, 0.8],
] as const;
const SKY: readonly Kind[] = ['peony', 'willow', 'ring', 'palm', 'peony', 'willow'];
const SCALE = 1.7;
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = (a: number, b: number) => a + Math.random() * (b - a);

export function createFinale(
	scene: Scene,
	look: LookMaker,
	sparks: Sparks,
	onBang: (far: number) => void,
) {
	const cube = MeshBuilder.CreateBox('newyear', { size: BLOCK * SCALE * 0.94 }, scene);
	const gold = look('newyear', {
		color: '#ffcf70',
		metal: 1,
		rough: 0.18,
		glow: '#ffae3d',
		power: 0,
	});
	cube.material = gold;
	const places = blocksOf('2027', [0, 0, 0], 1).map((p) => new Vector3(...p).scale(SCALE));
	const base = new Vector3(yearAt[0], 6, yearAt[2] - 16);
	const matrices = new Float32Array(places.length * 16);
	const delays = places.map((p) => 0.35 * (p.y / 10) + Math.random() * 1.1);
	cube.thinInstanceSetBuffer('matrix', matrices, 16, false);
	cube.alwaysSelectAsActiveMesh = true;
	cube.setEnabled(false);
	let time = -1;
	let nextRocket = 0;

	/** The blocks fly together from all over the terrace */
	function gather() {
		places.forEach((p, i) => {
			const t = Math.min(1, Math.max(0, (time - delays[i]) / 1.9));
			const e = 1 - (1 - t) ** 4;
			const swirl = (1 - e) * 5;
			const far = 1 + (1 - e) * 2.4;
			const at = new Vector3(
				base.x + p.x * far + Math.sin(i * 7.1 + swirl) * swirl * 3,
				base.y + p.y * e - (1 - e) * 3 + Math.sin(e * Math.PI) * 7,
				base.z + p.z + Math.cos(i * 3.7 + swirl) * swirl * 5,
			);
			Matrix.RotationYawPitchRoll(swirl * 2, swirl * 1.3 + i * (1 - e), 0)
				.scale(t > 0 ? 1 : 0)
				.setTranslation(at)
				.copyToArray(matrices, i * 16);
		});
		cube.thinInstanceBufferUpdated('matrix');
		gold.emissiveIntensity = 0.1 + 1.5 * Math.min(1, Math.max(0, (time - 2.4) / 0.8));
	}

	function rocket(at?: Vector3) {
		const place =
			at ?? new Vector3(base.x + between(-62, 62), between(30, 62), base.z - between(16, 70));
		const kind = pick(SKY);
		const big = kind === 'willow' ? 21 : between(20, 36);
		sparks.burst({
			at: place,
			kind,
			color: pick(COLORS),
			reach: big,
			life: kind === 'willow' ? 4.2 : 2.8,
		});
		if (Math.random() < 0.45)
			sparks.burst({
				at: place,
				kind: 'peony',
				color: pick(COLORS),
				reach: big * 0.5,
				life: 2,
				delay: 0.12,
			});
		onBang(place.length());
	}

	function fountains() {
		for (const x of [-26, -14, 14, 26])
			sparks.burst({
				at: new Vector3(base.x + x, 0.2, base.z + 7),
				kind: 'fountain',
				color: [1, 0.75, 0.35],
				reach: 17,
				life: 14,
				delay: 2.2,
			});
	}

	return {
		meshes: [cube],
		/** The number as single blocks, to be knocked down */
		loosen(play: Play) {
			cube.setEnabled(false);
			const size = BLOCK * SCALE * 0.94;
			const one = MeshBuilder.CreateBox('loose', { size }, scene);
			one.material = gold;
			return play
				.stack(
					places.map((p) => base.add(p)),
					size,
				)
				.map(({ node }, i) => {
					const mesh = i ? one.createInstance(`loose${i}`) : one;
					mesh.parent = node;
					return mesh;
				});
		},
		base,
		rocket,
		get running() {
			return time >= 0;
		},
		start() {
			time = 0;
			nextRocket = 1.9;
			cube.setEnabled(true);
			fountains();
		},
		update(dt: number) {
			if (time < 0) return;
			time += dt;
			if (time < 4.5) gather();
			if (time > nextRocket) {
				const dense = time < 26;
				rocket();
				if (dense && Math.random() < 0.4) rocket();
				nextRocket = time + (dense ? between(0.22, 0.6) : between(1.2, 3.2));
			}
		},
	};
}
