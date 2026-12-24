// Cannon, funnel, looping, burning hoop, bottles and fuse: the looks of machine/ride.ts.
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { v } from '../machine/bodies.ts';
import { shot, type Machine } from '../machine/machine.ts';
import { spotAt, total } from '../machine/path.ts';
import * as r from '../machine/ride.ts';
import { gutter } from './gutter.ts';
import { painted, wood, type LookMaker } from './look.ts';

interface Metals {
	brass: PBRMaterial;
	rim: PBRMaterial;
	steel: PBRMaterial;
}

function cannon(scene: Scene, look: LookMaker, { rim }: Metals) {
	const iron = look('iron', { color: '#2a2d3a', metal: 1, rough: 0.3 });
	const pivot = new TransformNode('cannon', scene);
	pivot.position = v(r.cannonAt);
	const shape = [
		[0, -1.9],
		[0.75, -1.8],
		[1.05, -1.2],
		[1.05, 0.6],
		[0.95, 0.7],
		[0.9, 3.6],
		[1.12, 3.8],
		[1.12, 4.2],
		[0.72, 4.2],
		[0.68, 1],
	].map(([x, y]) => new Vector3(x, y, 0));
	const barrel = MeshBuilder.CreateLathe(
		'barrel',
		{ shape, tessellation: 40, sideOrientation: Mesh.DOUBLESIDE },
		scene,
	);
	barrel.material = iron;
	barrel.parent = pivot;
	barrel.rotation.x = Math.PI / 2;
	const bands = [0.65, 3.7, -1.2].map((z) => {
		const band = MeshBuilder.CreateTorus(
			'band',
			{ diameter: 2.1, thickness: 0.2, tessellation: 40 },
			scene,
		);
		band.material = rim;
		band.parent = pivot;
		band.position.z = z;
		band.rotation.x = Math.PI / 2;
		return band;
	});
	const wheels = [-1.45, 1.45].map((x) => {
		const wheel = MeshBuilder.CreateTorus(
			'wheel',
			{ diameter: 3.4, thickness: 0.32, tessellation: 40 },
			scene,
		);
		wheel.material = rim;
		wheel.position = v(r.cannonAt).add(new Vector3(x, -0.45, 0));
		wheel.rotation.z = Math.PI / 2;
		return wheel;
	});
	const aim = shot(v(r.cannonAt), v(r.landing), r.FLIGHT).normalize();
	const [from, to] = [new Vector3(0, 0, 1), aim];
	return {
		meshes: [barrel, ...bands, ...wheels] as AbstractMesh[],
		muzzle: v(r.cannonAt).add(aim.scale(4.4)),
		aim,
		/** 0 = level, as the marble comes in; 1 = at the funnel */
		turn(t: number, kick: number) {
			const e = t * t * (3 - 2 * t);
			const dir = Vector3.Lerp(from, to, e).normalize();
			pivot.rotationQuaternion = Quaternion.RotationYawPitchRoll(
				Math.atan2(dir.x, dir.z),
				-Math.asin(dir.y),
				0,
			);
			pivot.position = v(r.cannonAt).subtract(dir.scale(kick));
		},
	};
}

function funnel(scene: Scene, look: LookMaker, { steel, rim }: Metals) {
	const [x, y, z] = r.FUNNEL.at;
	const copper = look('copper', { color: '#ff9a62', metal: 1, rough: 0.2 });
	copper.backFaceCulling = false;
	const bowl = MeshBuilder.CreateLathe(
		'funnel',
		{
			shape: r.funnelShape.map(([a, b]) => new Vector3(a, b, 0)),
			tessellation: 96,
			sideOrientation: Mesh.DOUBLESIDE,
		},
		scene,
	);
	bowl.position.set(x, y, z);
	bowl.material = copper;
	const [top, edge] = r.funnelShape[r.funnelShape.length - 1];
	const ring = MeshBuilder.CreateTorus(
		'funnel-ring',
		{ diameter: top * 2, thickness: 0.34, tessellation: 96 },
		scene,
	);
	ring.position.set(x, y + edge, z);
	ring.material = look('neon', { color: '#200814', glow: '#ff4fa0', power: 2.6 });
	const drum = MeshBuilder.CreateCylinder(
		'drum',
		{
			height: 2.6,
			diameterTop: 2.2,
			diameterBottom: 2.5,
			cap: Mesh.NO_CAP,
			sideOrientation: Mesh.DOUBLESIDE,
		},
		scene,
	);
	drum.position.set(x, y - 0.9, z);
	drum.material = rim;
	const legs = [0, 1, 2, 3].flatMap((i) => {
		const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
		const [cx, cz] = [Math.cos(a), Math.sin(a)];
		const leg = MeshBuilder.CreateTube(
			'tower',
			{
				path: [
					new Vector3(x + cx * 8.5, 0, z + cz * 8.5),
					new Vector3(x + cx * 6.6, y + 4.6, z + cz * 6.6),
				],
				radius: 0.26,
			},
			scene,
		);
		leg.material = steel;
		return [leg];
	});
	const hoops = [6, 13, 20].map((h) => {
		const wide = 2 * (8.5 - (1.9 * h) / (y + 4.6));
		const hoop = MeshBuilder.CreateTorus(
			'brace',
			{ diameter: wide, thickness: 0.2, tessellation: 64 },
			scene,
		);
		hoop.position.set(x, h, z);
		hoop.material = steel;
		return hoop;
	});
	return [bowl, ring, drum, ...legs, ...hoops];
}

function supports(scene: Scene, m: PBRMaterial) {
	const meshes: Mesh[] = [];
	const at = (d: number) => spotAt(r.ridePath, d);
	for (let d = 9; d < total(r.ridePath); d += 7) {
		const { at: p, ahead } = at(d);
		// none inside the looping
		if (Math.abs(ahead[1]) > 0.75 || p[1] > 24 || (p[2] < -3 && p[1] > 3.4)) continue;
		const post = MeshBuilder.CreateCylinder(
			'prop',
			{ height: p[1], diameterTop: 0.22, diameterBottom: 0.4 },
			scene,
		);
		post.position.set(p[0], p[1] / 2 - 0.06, p[2]);
		meshes.push(post);
	}
	for (const mesh of meshes) mesh.material = m;
	return meshes;
}

function turbo(scene: Scene, look: LookMaker) {
	const m = look('turbo', { color: '#062a30', glow: '#2ff3ff', power: 2.4 });
	const end = total(r.ridePath);
	const rings = [1, 3, 5].map((back) => {
		const { at, ahead } = spotAt(r.ridePath, end - back);
		const ring = MeshBuilder.CreateTorus(
			'turbo',
			{ diameter: 2.7, thickness: 0.17, tessellation: 48 },
			scene,
		);
		ring.position.set(at[0], at[1] + 0.6, at[2]);
		ring.rotationQuaternion = Quaternion.FromUnitVectorsToRef(
			Vector3.Up(),
			v(ahead),
			new Quaternion(),
		);
		ring.material = m;
		return ring;
	});
	return { rings, m };
}

function burningHoop(scene: Scene, look: LookMaker, { steel }: Metals) {
	const hoop = MeshBuilder.CreateTorus(
		'hoop',
		{ diameter: 5.4, thickness: 0.34, tessellation: 64 },
		scene,
	);
	hoop.position = v(r.hoop);
	hoop.rotation.z = Math.PI / 2;
	hoop.material = look('fire', { color: '#401000', glow: '#ff6a1a', power: 3.2 });
	const post = MeshBuilder.CreateCylinder(
		'hoop-post',
		{ height: r.hoop[1] - 2.7, diameter: 0.3 },
		scene,
	);
	post.position.set(r.hoop[0], (r.hoop[1] - 2.7) / 2, r.hoop[2]);
	post.material = steel;
	return [hoop, post];
}

const FLASK = [
	[0, 0],
	[0.5, 0],
	[0.52, 0.1],
	[0.52, 1.75],
	[0.47, 2],
	[0.3, 2.35],
	[0.2, 2.65],
	[0.19, 3],
	[0.24, 3.02],
	[0.24, 3.14],
	[0.17, 3.16],
	[0.17, 3.4],
	[0, 3.4],
] as const;

function bottles(scene: Scene, look: LookMaker, machine: Machine) {
	const lathe = (name: string, points: readonly (readonly [number, number])[], more: number) =>
		MeshBuilder.CreateLathe(
			name,
			{
				shape: points.map(([x, y]) => new Vector3(x + more, y - r.PIN.height / 2, 0)),
				tessellation: 32,
				sideOrientation: Mesh.DOUBLESIDE,
			},
			scene,
		);
	const glass = lathe('flask', FLASK, 0);
	glass.material = look('flask', { color: '#0d3a20', rough: 0.08, coat: true });
	const foil = lathe('flask-foil', FLASK.slice(5, 11), 0.012);
	foil.material = look('flask-foil', { color: '#ffc65c', metal: 1, rough: 0.25 });
	const label = lathe(
		'flask-label',
		[
			[0.53, 0.45],
			[0.53, 1.5],
		],
		0,
	);
	label.material = look('flask-label', { color: '#f4ead2', rough: 0.7 });
	return machine.pins.flatMap(({ node }, i) =>
		[glass, foil, label].map((mesh) => {
			const one = i ? mesh.createInstance(`${mesh.name}${i}`) : mesh;
			one.parent = node;
			return one as AbstractMesh;
		}),
	);
}

function lane(scene: Scene, look: LookMaker) {
	const [from, to] = [r.jump[0] - 6, r.pins[r.pins.length - 1][0] - 3];
	const floor = MeshBuilder.CreateBox(
		'lane',
		{ width: from - to, height: 0.08, depth: 8.4 },
		scene,
	);
	floor.position.set((from + to) / 2, 0.02, r.jump[2]);
	const m = look('lane', { color: '#ffffff', rough: 0.22, coat: true });
	m.albedoTexture = painted(scene, 'lane', 2048, 512, wood);
	m.albedoColor.set(1.9, 1.7, 1.4);
	floor.material = m;
	return floor;
}

/** A cord of short pieces, the last one first: it burns away by counting fewer of them */
function fuse(scene: Scene, look: LookMaker) {
	const pieces = 220;
	const long = total(r.fusePath) / pieces;
	const piece = MeshBuilder.CreateCylinder(
		'fuse',
		{ height: long * 1.15, diameter: 0.17, tessellation: 8 },
		scene,
	);
	piece.material = look('fuse', { color: '#d8c7a4', rough: 0.9, glow: '#ff9a3c', power: 0.12 });
	const buffer = new Float32Array(pieces * 16);
	for (let i = 0; i < pieces; i++) {
		const { at, ahead } = spotAt(r.fusePath, (pieces - i - 0.5) * long);
		const turn = Quaternion.FromUnitVectorsToRef(Vector3.Up(), v(ahead), new Quaternion());
		Matrix.Compose(Vector3.One(), turn, v(at)).copyToArray(buffer, i * 16);
	}
	piece.thinInstanceSetBuffer('matrix', buffer, 16, true);
	piece.alwaysSelectAsActiveMesh = true;
	return {
		mesh: piece,
		/** How much is burnt, 0 to 1; gives the place of the flame */
		burn(t: number) {
			piece.thinInstanceCount = Math.max(0, Math.round(pieces * (1 - t)));
			piece.setEnabled(t < 1);
			return v(spotAt(r.fusePath, total(r.fusePath) * Math.min(1, t)).at);
		},
	};
}

export function createRideProps(scene: Scene, look: LookMaker, machine: Machine, metals: Metals) {
	const gun = cannon(scene, look, metals);
	gun.turn(0, 0);
	const boost = turbo(scene, look);
	const cord = fuse(scene, look);
	const meshes: AbstractMesh[] = [
		...gun.meshes,
		...funnel(scene, look, metals),
		...gutter(
			scene,
			'ride',
			r.ridePath,
			{ radius: 0.8, left: 82, right: 82 },
			metals.brass,
			metals.rim,
		),
		...supports(scene, metals.steel),
		...boost.rings,
		...burningHoop(scene, look, metals),
		...bottles(scene, look, machine),
		lane(scene, look),
		cord.mesh,
	];
	return { meshes, gun, burn: cord.burn };
}
