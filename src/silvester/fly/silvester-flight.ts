// The first morning of the year: a coast city to fly over. On autopilot while the page is
// scrolled, by hand after a tap. Loaded late (main.ts); the file name keeps the chunk out of the
// desktop app's prefetch list (prefetch-plugin.ts).
import type { Audio } from '../../greetings/audio.ts';
import type { Vec3 } from '../../greetings/mat.ts';
import type { GL } from '../../greetings/webgl.ts';
import { createBursts } from '../bursts.ts';
import type { Camera } from '../camera.ts';
import type { Sound } from '../sound.ts';
import { FLIGHT } from '../timeline.ts';
import { $ } from '../ui.ts';
import { chaseStart, flightCamera, follow, planeMatrix, sunOnScreen } from './camera.ts';
import { createControls } from './controls.ts';
import { skyAt } from './day.ts';
import { createEngine } from './engine.ts';
import { type Bump, createObstacles, cruise, fly, heading, passes, type Plane } from './flight.ts';
import { createHud } from './hud.ts';
import { land } from './land.ts';
import { createFlightRenderer, type Detail, type FlightFrame } from './renderer.ts';
import { RINGS, ringsFrom, ROUTE, routeAt } from './route.ts';
import { buildTown } from './town.ts';

const HINTS: Readonly<Partial<Record<Bump, readonly [string, string]>>> = {
	wall: ['HOPPLA', 'Das Haus stand gestern noch woanders.'],
	border: ['HIER ENDET 2027', 'Dahinter ist 2028. Noch nicht fertig.'],
};
const GOLD: Vec3 = [1, 0.62, 0.12];
const PINK: Vec3 = [0.5, 0.06, 0.24];

/** Rings stand across the route. */
const RING_YAWS = RINGS.map(({ at }) => {
	const i = ROUTE.indexOf(at);
	const [a, b] = [routeAt(i - 0.02), routeAt(i + 0.02)];
	return Math.atan2(b[0] - a[0], -(b[2] - a[2]));
});

export interface FlightDeps {
	gl: GL;
	audio: Audio;
	sound: Sound;
	/** 0..1: how many trees and cars this device gets */
	share: number;
	calm: boolean;
	onLand: () => void;
}

export function createFlight({ gl, audio, sound, share, calm, onLand }: FlightDeps) {
	const blocks = buildTown();
	const hit = createObstacles(blocks);
	const renderer = createFlightRenderer(gl, blocks, hit, share);
	const bursts = createBursts((r) => sound.boom(FLIGHT, r.power));
	const engine = createEngine(audio);
	const hud = createHud();
	const controls = createControls($('boost'), { rocket, land: stop });
	let route = 0;
	let { plane } = cruise(0, 0);
	let chase = chaseStart(plane);
	let cam: Camera = flightCamera(chase, 1);
	let flying = false;
	let time = 0;
	let day = 0.02;
	let open: readonly number[] = ringsFrom(0);
	let last: Bump = 'none';
	let quiet = 0;

	/** Somewhere in front of the plane, high over city or bay */
	function ahead(): Vec3 {
		const f = heading({ yaw: plane.yaw + (Math.random() - 0.5) * 0.9, pitch: 0 });
		const far = 330 + Math.random() * 260;
		return [plane.at[0] + f[0] * far, 130 + Math.random() * 110, plane.at[2] + f[2] * far];
	}
	function rocket() {
		bursts.launch(ahead(), FLIGHT, 1.1);
		sound.climb(FLIGHT);
	}
	function stop() {
		if (!flying) return;
		flying = false;
		controls.stop();
		engine.stop();
		hud.show(false);
		onLand();
	}

	function collect(before: Vec3) {
		const found = open.find((i) => passes(before, plane.at, RINGS[i]));
		if (found === undefined) return;
		open = open.filter((i) => i !== found);
		engine.wish(RINGS.length - open.length - 1);
		hud.photo(open.length ? found : RINGS.length, open.length ? 5 : 14);
		if (open.length) return hud.say(RINGS[found].wish, 'Wunsch notiert.');
		engine.finish();
		for (let i = 0; i < 5; i++) bursts.launch(ahead(), FLIGHT, 1.2);
		hud.say('WÜNSCHE ERFÜLLT', 'Alle zwölf. 2027 kann kommen. Wim und Julia', 9);
	}

	function react(bump: Bump, dt: number) {
		quiet = Math.max(0, quiet - dt);
		if (bump === last || quiet > 0) return;
		last = bump;
		const hint = HINTS[bump];
		if (bump === 'wall') engine.bump();
		if (bump === 'water') engine.splash();
		if (hint) hud.say(...hint);
		if (bump !== 'none') quiet = 0.8;
	}

	function steer(dt: number) {
		const before = plane.at;
		const result = fly(plane, controls.read(), dt, hit);
		plane = result.plane;
		react(result.bump, dt);
		collect(before);
		engine.run(Math.max(0, (plane.speed - 60) / 65), plane.pitch);
	}

	function ringData(): Float32Array {
		const data = new Float32Array(RINGS.length * 8);
		RINGS.forEach(({ at }, i) => {
			const next = open[0] === i;
			let size = 0;
			if (open.includes(i) && flying) size = next ? 1 + 0.05 * Math.sin(time * 5) : 0.9;
			data.set([...at, RING_YAWS[i], size, ...(next ? GOLD : PINK)], i * 8);
		});
		return data;
	}

	function frame(): FlightFrame {
		const { lamps, colors } = bursts.flashes(calm);
		const skims = plane.at[1] < 4 && land(plane.at[0], plane.at[2]) < 0;
		return {
			cam,
			model: planeMatrix(plane),
			at: plane.at,
			sky: skyAt(day),
			time,
			rockets: bursts.list,
			lamps,
			lampColors: colors,
			rings: ringData(),
			wake: [plane.at[0], plane.at[2], plane.yaw, skims ? 1 : 0],
		};
	}
	let current = frame();

	return {
		get flying() {
			return flying;
		},
		/** All wishes came true: time for the cannons */
		get fulfilled() {
			return open.length === 0;
		},
		start() {
			flying = true;
			open = ringsFrom(route);
			controls.start();
			hud.show(true);
			hud.say('ZWÖLF WÜNSCHE', 'Flieg durch die Ringe. Der goldene ist der nächste.', 4.5);
		},
		stop,
		rocket,
		step(dt: number, aspect: number) {
			time += dt;
			if (flying) steer(dt);
			else {
				const next = cruise(route, dt);
				[route, plane] = [next.t, next.plane];
			}
			// the day passes with the wishes
			const goal = flying ? 0.02 + 0.98 * (1 - open.length / RINGS.length) : 0.02;
			day += Math.max(-dt * 0.2, Math.min(dt * 0.045, goal - day));
			chase = follow(
				chase,
				plane,
				dt,
				flying ? 0 : 0.5 * Math.sin(time * 0.11),
				aspect < 1 ? 1.45 : 1,
			);
			cam = flightCamera(chase, aspect);
			bursts.step(dt, flying && open.length === 0 ? 1.6 : 0, FLIGHT, ahead);
			current = frame();
			if (flying) hud.update(plane, cam, open);
		},
		prepare: (size: readonly [number, number], detail: Detail) =>
			renderer.prepare(current, size, detail),
		draw: (size: readonly [number, number]) => renderer.draw(current, size),
		/** For the lens flare in post.ts */
		get screen() {
			const { sun, night } = current.sky;
			const seen: Vec3 = sun[1] > -0.02 ? sunOnScreen(cam, sun) : [0, 0, 0];
			return { sun: seen, rush: calm ? 0 : chase.rush, night };
		},
		/** After landing the autopilot goes on from the nearest point of its route. */
		resume() {
			const far = (i: number) => Math.hypot(...ROUTE[i].map((v, k) => v - plane.at[k]));
			route = ROUTE.reduce((best, _, i) => (far(i) < far(best) ? i : best), 0);
			({ plane } = cruise(route, 0));
			chase = chaseStart(plane);
		},
	};
}
export type Flight = ReturnType<typeof createFlight>;
