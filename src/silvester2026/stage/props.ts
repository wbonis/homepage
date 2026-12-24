// What the machine looks like. Every visible thing hangs on the body that moves it.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';
import * as c from '../machine/course.ts';
import type { Machine } from '../machine/machine.ts';
import { chimes } from '../machine/notes.ts';
import { spotAt, total, type Path, type Vec } from '../machine/path.ts';
import { gutter } from './gutter.ts';
import { painted, wood, type LookMaker } from './look.ts';
import { createRideProps } from './ride-props.ts';

const v = (p: Vec) => new Vector3(...p);

function posts(scene: Scene, m: PBRMaterial, path: Path) {
	const meshes: AbstractMesh[] = [];
	for (let d = 5; d < total(path); d += 6.5) {
		const { at } = spotAt(path, d);
		const h = at[1] - 0.05;
		const post = MeshBuilder.CreateCylinder(
			'post',
			{ height: h, diameterTop: 0.2, diameterBottom: 0.34 },
			scene,
		);
		post.position.set(at[0], h / 2, at[2]);
		const foot = MeshBuilder.CreateCylinder(
			'foot',
			{ height: 0.14, diameterTop: 1.1, diameterBottom: 1.3, tessellation: 32 },
			scene,
		);
		foot.position.set(at[0], 0.07, at[2]);
		meshes.push(post, foot);
	}
	for (const mesh of meshes) mesh.material = m;
	return meshes;
}

/** They hold the spiral on the bottle */
function arms(scene: Scene, m: PBRMaterial) {
	const meshes: AbstractMesh[] = [];
	for (let d = 3; d < total(c.spiralPath) - 6; d += 5.4) {
		const { at } = spotAt(c.spiralPath, d);
		const from = new Vector3(at[0] * 0.4, at[1] - 0.6, at[2] * 0.4);
		const arm = MeshBuilder.CreateTube(
			'arm',
			{ path: [from, new Vector3(at[0], at[1] - 0.08, at[2])], radius: 0.1, tessellation: 8 },
			scene,
		);
		meshes.push(arm);
	}
	for (const mesh of meshes) mesh.material = m;
	return meshes;
}

const BOTTLE = [
	[0, 0],
	[2.7, 0],
	[2.95, 0.3],
	[2.95, 9.2],
	[2.8, 10.4],
	[2.3, 11.8],
	[1.6, 13.1],
	[1.2, 14.4],
	[1.05, 16],
	[1.05, 17.2],
	[1.25, 17.3],
	[1.25, 17.9],
	[1.05, 18],
	[0.85, 18],
	[0.85, 17],
].map(([x, y]) => new Vector3(x, y, 0));

function bottle(scene: Scene, look: LookMaker) {
	const glass = MeshBuilder.CreateLathe(
		'bottle',
		{ shape: BOTTLE, tessellation: 72, sideOrientation: Mesh.DOUBLESIDE },
		scene,
	);
	glass.material = look('glass', { color: '#0b2a17', metal: 0, rough: 0.06, coat: true });
	const foil = MeshBuilder.CreateLathe(
		'foil',
		{
			shape: BOTTLE.slice(6, 12).map((p) => new Vector3(p.x + 0.05, p.y, 0)),
			tessellation: 72,
			sideOrientation: Mesh.DOUBLESIDE,
		},
		scene,
	);
	foil.material = look('foil', { color: '#ffc65c', metal: 1, rough: 0.28 });
	const label = MeshBuilder.CreateCylinder(
		'label',
		{ height: 5.4, diameter: 5.98, tessellation: 72, cap: Mesh.NO_CAP },
		scene,
	);
	label.position.y = 5.2;
	const paper = look('label', { color: '#ffffff', rough: 0.75 });
	paper.albedoTexture = painted(scene, 'label', 2048, 512, (ctx, w, h) => {
		ctx.fillStyle = '#f4ead2';
		ctx.fillRect(0, 0, w, h);
		ctx.strokeStyle = '#a97b2c';
		ctx.lineWidth = 8;
		ctx.strokeRect(-20, 22, w + 40, h - 44);
		ctx.textAlign = 'center';
		for (const x of [w * 0.25, w * 0.75]) {
			ctx.fillStyle = '#1d3a26';
			ctx.font = 'italic 700 150px Georgia, serif';
			ctx.fillText('Wim & Julia', x, 210);
			ctx.fillStyle = '#a97b2c';
			ctx.font = '600 58px Georgia, serif';
			ctx.fillText('JAHRGANG 2026', x, 310);
			ctx.fillStyle = '#3b3326';
			ctx.font = 'italic 44px Georgia, serif';
			ctx.fillText('trocken, stellenweise turbulent', x, 390);
		}
	});
	const print = paper.albedoTexture as Texture;
	print.wrapU = Texture.WRAP_ADDRESSMODE;
	print.uScale = -1;
	label.material = paper;
	const cork = MeshBuilder.CreateCylinder(
		'cork',
		{ height: 1.9, diameterTop: 2.1, diameterBottom: 1.6, tessellation: 40 },
		scene,
	);
	cork.position.y = 18.6;
	cork.material = look('cork', { color: '#c99a63', rough: 0.9 });
	return { meshes: [glass, foil, label, cork], cork };
}

function table(scene: Scene, look: LookMaker) {
	const { at, size } = c.TABLE;
	const top = MeshBuilder.CreateBox(
		'table',
		{ width: size[0], height: size[1], depth: size[2] },
		scene,
	);
	top.position = v(at);
	const m = look('walnut', { color: '#ffffff', rough: 0.42, coat: true });
	m.albedoTexture = painted(scene, 'walnut', 2048, 1024, wood);
	m.clearCoat.intensity = 0.55;
	m.clearCoat.roughness = 0.34;
	top.material = m;
	const leg = MeshBuilder.CreateCylinder(
		'leg',
		{ height: at[1] - size[1] / 2, diameterTop: 1.3, diameterBottom: 0.7 },
		scene,
	);
	leg.material = m;
	const legs = [-1, 1].flatMap((x) =>
		[-1, 1].map((z, i) => {
			const one = x < 0 && !i ? leg : leg.createInstance('leg');
			one.position.set(
				at[0] + (x * (size[0] - 3)) / 2,
				leg.getBoundingInfo().boundingBox.extendSize.y,
				at[2] + (z * (size[2] - 3)) / 2,
			);
			return one;
		}),
	);
	return [top, ...legs];
}

/** Cut to the frame, keeping the faces: they are in the upper half */
function crop(texture: Texture, frame: number) {
	const size = texture.getBaseSize();
	const ratio = size.width / size.height / frame;
	texture.uScale = Math.min(1, 1 / ratio);
	texture.vScale = Math.min(1, ratio);
	texture.uOffset = (1 - texture.uScale) / 2;
	texture.vOffset = (1 - texture.vScale) * 0.65;
}

const PRINT = { width: c.DOMINO.width - 0.26, height: c.DOMINO.height - 0.5 } as const;

function photoPrints(scene: Scene, look: LookMaker, urls: readonly string[]) {
	return urls.map((url, i) => {
		const m = look(`photo${i}`, { color: '#ffffff', rough: 0.4 });
		const texture: Texture = new Texture(
			url,
			scene,
			false,
			true,
			Texture.TRILINEAR_SAMPLINGMODE,
			() => crop(texture, PRINT.width / PRINT.height),
		);
		texture.anisotropicFilteringLevel = 8;
		texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
		m.albedoTexture = texture;
		m.emissiveTexture = texture;
		m.emissiveColor.set(0.22, 0.22, 0.22);
		return m;
	});
}

/** Every domino is a framed photo, the same on both sides */
function photoDominoes(
	scene: Scene,
	look: LookMaker,
	machine: Machine,
	prints: readonly PBRMaterial[],
) {
	const { width, height, thick } = c.DOMINO;
	const frame = MeshBuilder.CreateBox('frame', { width, height, depth: thick }, scene);
	frame.material = look('frame', { color: '#d9a75a', metal: 1, rough: 0.36 });
	return machine.stones.flatMap((stone, i) => {
		const box = i ? frame.createInstance(`frame${i}`) : frame;
		box.parent = stone.node;
		const faces = [1, -1].map((side) => {
			const face = MeshBuilder.CreatePlane(`photo${i}`, PRINT, scene);
			face.parent = stone.node;
			face.position.set(0, 0.1, side * (thick / 2 + 0.006));
			if (side > 0) face.rotation.y = Math.PI;
			face.material = prints[i % prints.length];
			return face;
		});
		return [box, ...faces];
	});
}

function gates(scene: Scene, look: LookMaker) {
	const all = chimes.map(({ spot, freq }, i) => {
		const ring = MeshBuilder.CreateTorus(
			`gate${i}`,
			{ diameter: 3.1, thickness: 0.16, tessellation: 48 },
			scene,
		);
		const dir = v(spot.ahead);
		ring.position = v(spot.at).add(new Vector3(0, 0.75, 0));
		ring.rotation.set(Math.PI / 2, Math.atan2(dir.x, dir.z), 0);
		const hue = (freq - 261) / 330;
		const m = look(`gate${i}`, {
			color: '#d9a35a',
			metal: 1,
			rough: 0.2,
			glow: hue > 0.6 ? '#ff5fa8' : hue > 0.3 ? '#ffb02e' : '#38b6ff',
			power: 0,
		});
		ring.material = m;
		return { ring, m };
	});
	return {
		meshes: all.map((g) => g.ring as AbstractMesh),
		light: (i: number, power: number) => (all[i].m.emissiveIntensity = power),
	};
}

function mirrorBall(scene: Scene, look: LookMaker, machine: Machine) {
	const core = MeshBuilder.CreateSphere(
		'disco',
		{ diameter: c.DISCO.radius * 2, segments: 20 },
		scene,
	);
	core.convertToFlatShadedMesh();
	core.material = look('mirrors', { color: '#eef2ff', metal: 1, rough: 0.07 });
	core.parent = machine.disco.node;
	const cap = MeshBuilder.CreateCylinder('cap', { height: 0.5, diameter: 0.9 }, scene);
	cap.position.y = c.DISCO.radius + 0.15;
	cap.material = look('cap', { color: '#ffc65c', metal: 1, rough: 0.25 });
	cap.parent = machine.disco.node;
	const rope = MeshBuilder.CreateTube(
		'rope',
		{ path: [Vector3.Zero(), new Vector3(0, 1, 0)], radius: 0.07, updatable: true },
		scene,
	);
	rope.material = look('rope', { color: '#c8c8d4', metal: 1, rough: 0.35 });
	const hook = v(c.pivot);
	let pulled = false;
	const update = () => {
		const at = machine.disco.node.position;
		const end = pulled ? at.add(new Vector3(0, 40, 0)) : hook;
		MeshBuilder.CreateTube('rope', {
			path: [at, end],
			radius: 0.07,
			instance: rope,
		});
	};
	const cable = MeshBuilder.CreateTube(
		'cable',
		{
			path: [hook.add(new Vector3(-58, 9, 0)), hook, hook.add(new Vector3(58, 9, 0))],
			radius: 0.08,
		},
		scene,
	);
	cable.material = rope.material;
	/** The cable is gone, the ball goes up on its rope */
	const pull = () => {
		pulled = true;
		cable.setEnabled(false);
	};
	return { meshes: [core, cap, rope, cable], update, pull };
}

function oldYear(scene: Scene, look: LookMaker, machine: Machine) {
	const m = look('old', { color: '#d3122f', rough: 0.3, coat: true, glow: '#ff1238', power: 0.2 });
	const cube = MeshBuilder.CreateBox('block', { size: c.BLOCK * 0.98 }, scene);
	cube.material = m;
	const meshes = machine.blocks.map((block, i) => {
		const one = i ? cube.createInstance(`block${i}`) : cube;
		one.parent = block.node;
		return one;
	});
	return { meshes, dim: (power: number) => (m.emissiveIntensity = power) };
}

export function createProps(
	scene: Scene,
	look: LookMaker,
	machine: Machine,
	photos: readonly string[],
) {
	const brass = look('brass', { color: '#e8a64e', metal: 1, rough: 0.24 });
	brass.backFaceCulling = false;
	const rim = look('rim', { color: '#ffd99a', metal: 1, rough: 0.12 });
	const steel = look('post', { color: '#b98545', metal: 1, rough: 0.35 });
	const marble = [machine.marble, machine.runner].map(({ node }, i) => {
		const ball = MeshBuilder.CreateSphere(
			`ball${i}`,
			{ diameter: c.MARBLE * 2, segments: 32 },
			scene,
		);
		ball.material = look(`ball${i}`, {
			color: '#ffffff',
			metal: 1,
			rough: 0.04,
			glow: i ? '#7fd0ff' : '#ffd27f',
			power: 0.35,
		});
		ball.parent = node;
		return ball;
	});
	const prints = photoPrints(scene, look, photos);
	const flask = bottle(scene, look);
	const gate = gates(scene, look);
	const ball = mirrorBall(scene, look, machine);
	const year = oldYear(scene, look, machine);
	/** Between the last camera and the new year */
	const lane: AbstractMesh[] = [
		...gutter(scene, 'chimes', c.chimePath, { radius: 0.8, left: 78, right: 78 }, brass, rim),
		...posts(scene, steel, c.chimePath),
		...gate.meshes,
		marble[1],
	];
	const wild = createRideProps(scene, look, machine, { brass, rim, steel });
	const showLane = (on: boolean) =>
		[...lane, ...wild.gun.meshes].forEach((mesh) => mesh.setEnabled(on));
	const meshes: AbstractMesh[] = [
		...wild.meshes,
		...lane,
		...gutter(scene, 'spiral', c.spiralPath, { radius: 0.8, left: 78, right: 78 }, brass, rim),
		...arms(scene, steel),
		...table(scene, look),
		...photoDominoes(scene, look, machine, prints),
		...flask.meshes,
		...ball.meshes,
		...year.meshes,
		marble[0],
	];
	for (const mesh of meshes) if (!mesh.isAnInstance) mesh.receiveShadows = true;
	return {
		meshes,
		cork: flask.cork,
		light: gate.light,
		dimOldYear: year.dim,
		update: ball.update,
		prints,
		wild,
		showLane,
		clearView() {
			showLane(false);
			ball.pull();
		},
	};
}
export type Props = ReturnType<typeof createProps>;
