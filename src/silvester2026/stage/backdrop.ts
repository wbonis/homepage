// The night around the machine: sky, skyline, wet terrace and strings of bulbs.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Plane } from '@babylonjs/core/Maths/math.plane.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { painted, type LookMaker } from './look.ts';

export const CENTER = new Vector3(30, 0, -8);

const flat = (scene: Scene, name: string, color: Color3) => {
	const m = new StandardMaterial(name, scene);
	m.disableLighting = true;
	m.emissiveColor = color;
	m.backFaceCulling = false;
	return m;
};

function sky(scene: Scene) {
	const dome = MeshBuilder.CreateSphere(
		'sky',
		{ diameter: 1500, sideOrientation: Mesh.BACKSIDE },
		scene,
	);
	dome.position = CENTER.clone();
	const m = flat(scene, 'sky', Color3.Black());
	m.emissiveTexture = painted(scene, 'sky', 2048, 1024, (ctx, w, h) => {
		const g = ctx.createLinearGradient(0, 0, 0, h);
		g.addColorStop(0, '#02030b');
		g.addColorStop(0.3, '#070b22');
		g.addColorStop(0.43, '#1a1740');
		g.addColorStop(0.485, '#4d2a55');
		g.addColorStop(0.51, '#8a4650');
		g.addColorStop(0.53, '#0a0812');
		g.addColorStop(1, '#030308');
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, w, h);
		for (let i = 0; i < 1500; i++) {
			const y = Math.random() ** 1.4 * h * 0.44;
			ctx.fillStyle = `rgb(220 230 255 / ${Math.random() ** 3 * 0.95})`;
			const s = Math.random() < 0.06 ? 2 : 1;
			ctx.fillRect(Math.random() * w, y, s, s);
		}
	});
	dome.material = m;
	dome.infiniteDistance = false;
	return dome;
}

/** Windows of one tile of facade */
function facade(scene: Scene) {
	return painted(scene, 'windows', 256, 512, (ctx, w, h) => {
		ctx.fillStyle = '#04050b';
		ctx.fillRect(0, 0, w, h);
		const warm = ['#ffd08a', '#ffb765', '#ffe6bd', '#a9ccff'];
		for (let y = 6; y < h; y += 16)
			for (let x = 5; x < w; x += 14) {
				if (Math.random() > 0.34) continue;
				ctx.globalAlpha = 0.25 + Math.random() * 0.75;
				ctx.fillStyle = warm[Math.floor(Math.random() * warm.length)];
				ctx.fillRect(x, y, 8, 9);
			}
		ctx.globalAlpha = 1;
	});
}

function skyline(scene: Scene) {
	const block = MeshBuilder.CreateBox('skyline', { size: 1, wrap: true }, scene);
	const m = flat(scene, 'skyline', Color3.Black());
	m.emissiveTexture = facade(scene);
	m.backFaceCulling = true;
	block.material = m;
	const places: Matrix[] = [];
	for (let i = 0; i < 420; i++) {
		const angle = Math.random() * Math.PI * 2;
		const away = 170 + Math.random() ** 0.8 * 260;
		const tall = 14 + Math.random() ** 3 * 92 * (0.6 + 0.4 * Math.cos(angle * 3));
		const wide = 10 + Math.random() * 16;
		places.push(
			Matrix.Compose(
				new Vector3(wide, tall, wide * (0.7 + Math.random() * 0.6)),
				Quaternion.RotationYawPitchRoll(Math.random() * 0.8, 0, 0),
				new Vector3(
					CENTER.x + Math.cos(angle) * away,
					tall / 2 - 6,
					CENTER.z + Math.sin(angle) * away,
				),
			),
		);
	}
	const buffer = new Float32Array(places.length * 16);
	places.forEach((p, i) => p.copyToArray(buffer, i * 16));
	block.thinInstanceSetBuffer('matrix', buffer, 16, true);
	block.alwaysSelectAsActiveMesh = true;
	return block;
}

/** Bulbs on sagging wires between masts around the terrace */
function bulbs(scene: Scene, look: LookMaker) {
	const masts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
		const a = (i / 8) * Math.PI * 2 + 0.2;
		return new Vector3(CENTER.x + Math.cos(a) * 62, 27, CENTER.z + Math.sin(a) * 66);
	});
	const bulb = MeshBuilder.CreateSphere('bulb', { diameter: 0.55, segments: 8 }, scene);
	bulb.material = look('bulb', { color: '#ffffff', glow: '#ffb35c', power: 5 });
	const spots: Vector3[] = [];
	const wires: Vector3[][] = [];
	masts.forEach((from, i) => {
		for (const to of [masts[(i + 1) % 8], masts[(i + 3) % 8]]) {
			const line = Array.from({ length: 25 }, (_, k) => {
				const t = k / 24;
				const p = Vector3.Lerp(from, to, t);
				p.y -= Math.sin(t * Math.PI) * 6;
				return p;
			});
			wires.push(line);
			spots.push(...line.slice(1, -1));
		}
	});
	const buffer = new Float32Array(spots.length * 16);
	spots.forEach((p, i) => Matrix.Translation(p.x, p.y - 0.35, p.z).copyToArray(buffer, i * 16));
	bulb.thinInstanceSetBuffer('matrix', buffer, 16, true);
	bulb.alwaysSelectAsActiveMesh = true;
	const wire = MeshBuilder.CreateLineSystem('wires', { lines: wires }, scene);
	wire.color = new Color3(0.05, 0.045, 0.05);
	const mast = MeshBuilder.CreateCylinder('mast', { height: 28, diameter: 0.45 }, scene);
	mast.material = look('mast', { color: '#15151c', metal: 1, rough: 0.5 });
	masts.forEach((m, i) => {
		const one = i ? mast.createInstance(`mast${i}`) : mast;
		one.position.set(m.x, 13.5, m.z);
	});
	return [bulb, mast];
}

export interface Ground {
	mesh: Mesh;
	mirror: MirrorTexture;
}

function terrace(scene: Scene, look: LookMaker, sharp: number): Ground {
	const mesh = MeshBuilder.CreateGround('terrace', { width: 420, height: 420 }, scene);
	mesh.position = new Vector3(CENTER.x, 0, CENTER.z);
	const m = look('terrace', { color: '#343642', metal: 0.2, rough: 0.12 }) as PBRMaterial;
	const mirror = new MirrorTexture('mirror', { ratio: sharp }, scene, true);
	mirror.mirrorPlane = new Plane(0, -1, 0, 0);
	mirror.adaptiveBlurKernel = 22;
	mirror.level = 0.75;
	m.reflectionTexture = mirror;
	mesh.material = m;
	mesh.receiveShadows = true;
	return { mesh, mirror };
}

export function createBackdrop(scene: Scene, look: LookMaker, sharp: number) {
	const dome = sky(scene);
	const city = skyline(scene);
	const glow = bulbs(scene, look);
	const ground = terrace(scene, look, sharp);
	ground.mirror.renderList = [dome, city, ...glow];
	return { ground, dome };
}
