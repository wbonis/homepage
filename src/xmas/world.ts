// The living globe: snow, lights, effects and picking over time. main.ts tells it what
// happened, it draws and says what was tapped.
import { createCamera, TAN, type View } from './camera.ts';
import { EGGS } from './eggs.ts';
import type { Effect } from './gags.ts';
import type { Quality } from './gl.ts';
import { HOUSES, houseSpots } from './layout.ts';
import { project, type Vec3 } from '../greetings/mat.ts';
import { KIND } from './mesh.ts';
import { castRay } from './ray.ts';
import { createRenderer } from './renderer.ts';
import { STAR_Y } from './scene.ts';
import type { ShakeMeter } from './shake.ts';
import { createSnow } from './snow.ts';
import { createSparks } from './sparks.ts';

const SNOW = 1700;
const HOUSE_RADIUS = 40;
const SMALL_RADIUS = 22;
const STAR: Vec3 = [0, STAR_Y, 0];

const ease = (from: number, to: number, dt: number, speed: number) =>
	from + (to - from) * (1 - Math.exp(-dt * speed));

export type Thing =
	| { type: 'house' | 'egg'; id: number }
	| { type: 'star' | 'snowman' | 'tree' | 'base' };

export interface WorldOptions {
	canvas: HTMLCanvasElement;
	shake: ShakeMeter;
	calm: boolean;
	/** Eggs that are in the basket already */
	found: ReadonlySet<number>;
	onFirework(): void;
}

export function createWorld({ canvas, shake, calm, found, onFirework }: WorldOptions) {
	const renderer = createRenderer(canvas);
	if (!renderer) return null;
	const { scene } = renderer;
	const camera = createCamera(calm);
	const spots = houseSpots();
	const snow = createSnow(SNOW);
	const sparks = createSparks(SNOW);
	const lit = new Float32Array(HOUSES);
	const eggs = new Float32Array(EGGS.length).map((_, i) => (found.has(i) ? 0 : 1));
	let target: ReadonlySet<number> = new Set();
	let lanterns = 0;
	let starOn = false;
	let [star, tree, time] = [0, 0, 0];
	let fx: { effect: Effect; house: number; age: number } | null = null;
	let [show, nextRocket, party] = [0, 0, 0];
	let view: View = camera.view(1, 1, [0, 0, 0]);
	let quality: Quality = { dpr: Math.min(devicePixelRatio || 1, 2), bloom: true, msaa: true };
	let slow = 0;

	const width = () => canvas.clientWidth || 1;
	const height = () => canvas.clientHeight || 1;
	const onScreen = (p: Vec3) => project(view.viewProj, p, width(), height());
	const houseAt = (i: number): Vec3 => [spots[i].x, spots[i].y + 0.4, spots[i].z];

	function rockets(dt: number) {
		show = Math.max(0, show - dt);
		nextRocket -= dt;
		if (show <= 0 || nextRocket > 0) return;
		nextRocket = 0.45 + Math.random() * 0.7;
		const a = camera.yaw + Math.PI + (Math.random() - 0.5) * 1.1;
		sparks.firework([Math.sin(a) * 8, 4 + Math.random() * 4, Math.cos(a) * 8]);
		onFirework();
	}

	/** Uniforms of the running effect, at rest when none runs. */
	function effectState() {
		const age = fx?.age ?? 99;
		const is = (e: Effect) => fx?.effect === e;
		const house = fx?.house ?? -9;
		const turn = Math.min(1, age / 2.4);
		return {
			power: is('blackout') && age < 1.9 ? Math.max(0, 1 - age * 3) : 1,
			hop: [house, is('hop') && age < 2.5 ? Math.abs(Math.sin(age * 7.5)) * 0.3 : 0] as const,
			disco: [house, is('disco') && age < 4.5 ? 1 : 0] as const,
			spin: is('spin') ? turn * turn * (3 - 2 * turn) * Math.PI * 2 : 0,
			blink: is('blink') && age < 3 && !calm ? 0.45 + 0.55 * Math.sign(Math.sin(age * 9)) : 1,
		};
	}

	function update(dt: number) {
		time += dt;
		shake.step(dt);
		camera.step(dt);
		snow.step(dt, shake.energy, camera.down);
		sparks.step(dt);
		party = Math.max(0, party - dt);
		if (fx) fx.age += dt;
		for (let i = 0; i < HOUSES; i++) lit[i] = ease(lit[i], target.has(i) ? 1 : 0, dt, 2.5);
		tree = ease(tree, starOn ? 1.05 : (target.size / HOUSES) * 0.8, dt, 1.2);
		star = ease(star, starOn ? 1 : 0, dt, 0.9);
		rockets(dt);
	}

	function draw() {
		const w = calm ? 0 : shake.energy * 0.22;
		view = camera.view(width(), height(), [Math.sin(time * 31) * w, Math.cos(time * 37) * w, 0]);
		const e = effectState();
		const shown = lit.slice();
		if (fx && e.blink !== 1) shown[fx.house] *= Math.max(0, e.blink);
		const pointCount = sparks.fill(snow, lanterns, time, {
			light: 0.8 + star * 0.4,
			// close up, flakes would turn into snowballs
			size: 1 / Math.max(1, camera.zoom) ** 0.65,
			party: party > 0,
		});
		const pose = { viewProj: view.viewProj, eye: view.eye, yaw: camera.yaw, tilt: camera.tilt };
		const lights = { lit: shown, eggs, tree, star };
		const points = { points: sparks.buffer, pointCount };
		renderer!.draw({ ...e, ...pose, ...lights, ...points, tanHalf: TAN, time }, quality);
	}

	/** Steady slow frames: less resolution first, then no bloom. */
	function watchSpeed(dt: number) {
		slow = Math.max(0, slow + (dt > 0.028 ? 1 : -0.5));
		if (slow < 45) return;
		slow = 0;
		if (quality.dpr > 1.25) quality = { ...quality, dpr: 1.25 };
		else if (quality.msaa) quality = { ...quality, msaa: false };
		else if (quality.dpr > 0.9) quality = { ...quality, dpr: 0.9 };
		else quality = { ...quality, bloom: false };
	}

	/** Small things may be missed by a finger's width, but must not be hidden behind something. */
	function near(p: Vec3, x: number, y: number, skip: number): boolean {
		const s = onScreen(p);
		if (s.depth <= 0 || Math.hypot(s.x - x, s.y - y) > SMALL_RADIUS) return false;
		const { eye } = view;
		const hit = castRay(scene, eye, [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], skip);
		return !hit || hit.t > 0.985;
	}

	function nearestHouse(x: number, y: number): Thing | null {
		const hits = spots
			.map((_, id) => ({ id, s: onScreen(houseAt(id)) }))
			.map(({ id, s }) => ({ id, d: Math.hypot(s.x - x, s.y - y) }))
			.sort((a, b) => a.d - b.d);
		return hits[0].d < HOUSE_RADIUS ? { type: 'house', id: hits[0].id } : null;
	}

	return {
		frame(dt: number) {
			watchSpeed(dt);
			update(Math.min(dt, 0.05));
			draw();
		},
		setVillage(houses: ReadonlySet<number>, lights: number, hasStar: boolean) {
			target = houses;
			lanterns = lights;
			starOn = hasStar;
		},
		tap(x: number, y: number): Thing | null {
			const egg = EGGS.findIndex(({ at }, i) => eggs[i] && near(at, x, y, KIND.egg));
			if (egg >= 0) return { type: 'egg', id: egg };
			if (near(STAR, x, y, KIND.star)) return { type: 'star' };
			const [w, h] = [width(), height()];
			const [px, py] = [((2 * x) / w - 1) * TAN * (w / h), (1 - (2 * y) / h) * TAN];
			const { forward: f, right: r, up: u, eye } = view;
			const dir = [0, 1, 2].map((i) => f[i] + r[i] * px + u[i] * py) as unknown as Vec3;
			// eggs in the basket are still in the mesh, only not drawn
			const hit = castRay(scene, eye, dir, KIND.egg);
			if (!hit) return null;
			if (hit.kind === KIND.snowman) return { type: 'snowman' };
			if (hit.kind === KIND.wood) return { type: 'base' };
			if (hit.id >= 0) return { type: 'house', id: hit.id };
			if (hit.kind === KIND.tree || hit.kind === KIND.bulb) return { type: 'tree' };
			return nearestHouse(x, y);
		},
		get upsideDown() {
			return camera.upsideDown;
		},
		position: onScreen,
		houseAt,
		focus: camera.focus,
		turn: (dx: number, dy: number) => camera.turn(dx, dy, width()),
		release: camera.release,
		zoomBy: camera.zoomBy,
		takeEgg(id: number) {
			eggs[id] = 0;
		},
		play(effect: Effect, house: number) {
			fx = { effect, house, age: 0 };
			const [x, y, z] = houseAt(Math.max(0, house));
			if (effect === 'smoke') sparks.smoke([x, y + 0.75, z]);
			if (effect === 'flurry') shake.kick(0.9);
		},
		/** Colorful snow */
		party(seconds: number) {
			party = seconds;
		},
		fireworks(seconds: number) {
			show = calm ? Math.min(seconds, 3) : seconds;
			nextRocket = 0.6;
		},
	};
}
export type World = NonNullable<ReturnType<typeof createWorld>>;
