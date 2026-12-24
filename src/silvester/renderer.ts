// Draws the visible eras: the same city, river, sky and rockets, once per strip of the screen.
import { program, type Program, vertexArray } from '../greetings/webgl.ts';
import type { Bursts } from './bursts.ts';
import { type Camera, pointAt } from './camera.ts';
import { buildCity, FLOATS, scatter, WHEEL } from './city.ts';
import { numberPoints } from './number.ts';
import { createPost, type Quality } from './post.ts';
import { CITY_FRAG, CITY_VERT, QUAD_VERT, SKY_FRAG } from './shaders.ts';
import { BURST_VERT, LIGHTS_VERT, POINT_FRAG, TRAIL } from './shaders-sparks.ts';
import type { Flight } from './fly/silvester-flight.ts';
import { ERAS, type EraView, FINALE, FLIGHT, LIGHT, ramp } from './timeline.ts';

const STARS = 170;

export interface FrameState {
	views: readonly EraView[];
	cam: Camera;
	bursts: Bursts;
	time: number;
	/** progress of the last era */
	light: number;
	load: number;
	calm: boolean;
	/** the coast city, as soon as it is loaded */
	flight: Flight | null;
}

/** How much of the solid city and of the sky is left during the last era */
function dims(era: number, light: number) {
	if (era !== FINALE) return { city: 1, sky: 1 };
	const back = ramp(LIGHT.done - 0.12, 1, light);
	const hush = ramp(LIGHT.rise, LIGHT.hush - 0.03, light) * (1 - ramp(0.58, 0.66, light));
	return { city: 1 - ramp(0, LIGHT.bare, light) + back * 0.5, sky: 1 - 0.9 * hush };
}

export function createRenderer(canvas: HTMLCanvasElement, sparks: number) {
	const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false });
	if (!gl) return null;
	const post = createPost(gl, canvas);
	const sky = program(gl, QUAD_VERT, SKY_FRAG);
	const cityProg = program(gl, CITY_VERT, CITY_FRAG);
	const burst = program(gl, BURST_VERT, POINT_FRAG);
	const lights = program(gl, LIGHTS_VERT, POINT_FRAG);
	const city = buildCity();
	const cityVao = vertexArray(gl, [3, 3, 2, 3], city.mesh).vao;
	const empty = gl.createVertexArray()!;
	const origins = scatter(city, sparks);
	const sparkVao = vertexArray(gl, [3, 2, 4], null);
	let stacked: boolean | null = null;

	function aimAtNumber(tall: boolean) {
		if (stacked === tall) return;
		stacked = tall;
		const goals = numberPoints('2027', tall, sparks);
		const data = new Float32Array(sparks * 9);
		for (let i = 0; i < sparks; i++) {
			data.set(origins.subarray(i * 3, i * 3 + 3), i * 9);
			data.set(goals.subarray(i * 2, i * 2 + 2), i * 9 + 3);
			data.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 9 + 5);
		}
		gl!.bindBuffer(gl!.ARRAY_BUFFER, sparkVao.buffer);
		gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.STATIC_DRAW);
	}

	function use(p: Program, s: FrameState, style: number) {
		gl!.useProgram(p.p);
		gl!.uniformMatrix4fv(p.loc('uViewProj'), false, new Float32Array(s.cam.viewProj));
		gl!.uniform1i(p.loc('uStyle'), style);
		gl!.uniform1f(p.loc('uTime'), s.time);
		gl!.uniform1f(p.loc('uScale'), post.size[1] / (2 * s.cam.tan));
	}

	/** The great burst lights smoke, city and river, too. */
	function flashes(p: Program, s: FrameState, style: number) {
		const { lamps, colors } = s.bursts.flashes(s.calm);
		const glow = ramp(LIGHT.burst - 0.03, LIGHT.burst - 0.01, s.light);
		const power =
			style === ERAS[FINALE].style ? glow * (1 - ramp(LIGHT.burst, LIGHT.done, s.light)) : 0;
		if (power > 0) {
			lamps.set([...pointAt(s.cam, 0, 0.16, -5), power * (s.calm ? 0.4 : 0.75)]);
			colors.set([1, 0.7, 0.42]);
		}
		gl!.uniform4fv(p.loc('uFlash[0]'), lamps);
		gl!.uniform3fv(p.loc('uFlashColor[0]'), colors);
	}

	function drawSky(s: FrameState, style: number, dim: number) {
		use(sky, s, style);
		flashes(sky, s, style);
		const wide = Math.min(1, Math.max(0, s.cam.aspect - 0.6));
		const moon = 1 - ramp(LIGHT.rise, LIGHT.hush - 0.05, s.light);
		gl!.uniform3f(sky.loc('uMoon'), -0.19 - 0.24 * wide, 0.36 - 0.06 * wide, moon);
		gl!.uniform2f(sky.loc('uSize'), ...post.size);
		gl!.uniform3f(sky.loc('uRight'), ...s.cam.right);
		gl!.uniform3f(sky.loc('uUp'), ...s.cam.up);
		gl!.uniform3f(sky.loc('uForward'), ...s.cam.forward);
		gl!.uniform3f(sky.loc('uEye'), ...s.cam.eye);
		gl!.uniform1f(sky.loc('uTan'), s.cam.tan);
		gl!.uniform1f(sky.loc('uDim'), dim);
		gl!.bindVertexArray(post.quad);
		gl!.drawArrays(gl!.TRIANGLES, 0, 3);
	}

	function drawCity(s: FrameState, era: number, dim: number) {
		if (dim < 0.01) return;
		const { style, age } = ERAS[era];
		gl!.enable(gl!.DEPTH_TEST);
		use(cityProg, s, style);
		flashes(cityProg, s, style);
		gl!.uniform3f(cityProg.loc('uWheel'), ...WHEEL);
		gl!.uniform1f(cityProg.loc('uDim'), dim);
		gl!.uniform1f(cityProg.loc('uAge'), age);
		gl!.bindVertexArray(cityVao);
		for (const mirror of [-1, 1]) {
			gl!.uniform1f(cityProg.loc('uMirror'), mirror);
			gl!.drawArrays(gl!.TRIANGLES, 0, city.mesh.length / FLOATS);
		}
		gl!.disable(gl!.DEPTH_TEST);
	}

	function drawBursts(s: FrameState, style: number, mirror: number) {
		use(burst, s, style);
		gl!.uniform1f(burst.loc('uMirror'), mirror);
		gl!.uniform1f(burst.loc('uUnit'), 1);
		gl!.bindVertexArray(empty);
		for (const r of s.bursts.list) {
			gl!.uniform3f(burst.loc('uFrom'), ...r.at);
			gl!.uniform3f(burst.loc('uColorA'), ...r.colors[0]);
			gl!.uniform3f(burst.loc('uColorB'), ...r.colors[1]);
			gl!.uniform1f(burst.loc('uAge'), r.age);
			gl!.uniform1f(burst.loc('uSeed'), r.seed);
			gl!.uniform1f(burst.loc('uPower'), r.power);
			gl!.uniform1i(burst.loc('uShape'), r.shape);
			gl!.drawArrays(gl!.POINTS, 0, STARS * TRAIL);
		}
	}

	function drawLights(s: FrameState, mirror: number) {
		if (s.light < -0.03) return;
		const { cam } = s;
		const tall = cam.aspect < 0.8;
		aimAtNumber(tall);
		const half = cam.tan * (cam.eye[2] + 5);
		use(lights, s, ERAS[FINALE].style);
		gl!.uniform1f(lights.loc('uMirror'), mirror);
		gl!.uniform1f(lights.loc('uP'), s.light);
		gl!.uniform1f(lights.loc('uShare'), 0.93);
		gl!.uniform1f(lights.loc('uAspect'), Math.min(1.7, Math.max(0.42, cam.aspect * 0.95)));
		// fewer sparks on phones, so each one is brighter
		gl!.uniform1f(lights.loc('uGain'), Math.min(1.8, Math.sqrt(170_000 / sparks)));
		gl!.uniform3f(lights.loc('uCenter'), ...pointAt(cam, 0, 0.16, -5));
		gl!.uniform3f(lights.loc('uGoalAt'), ...pointAt(cam, 0, 0.32, -5));
		const width = tall ? Math.min(half * cam.aspect * 0.86, half * 0.42) : half * cam.aspect * 0.62;
		gl!.uniform1f(lights.loc('uGoalSize'), Math.min(width, half * 1.05));
		gl!.uniform1f(lights.loc('uBurstSize'), half * Math.max(0.8, Math.min(1.25, cam.aspect * 0.8)));
		gl!.bindVertexArray(sparkVao.vao);
		gl!.drawArrays(gl!.POINTS, 0, sparks);
	}

	const drawNight = (s: FrameState, view: EraView, style: number) => {
		const dim = dims(view.era, s.light);
		drawSky(s, style, dim.sky);
		drawCity(s, view.era, dim.city);
		gl!.enable(gl!.BLEND);
		// adds light, or covers in flat design; the water mask in alpha stays
		gl!.blendFuncSeparate(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA, gl!.ZERO, gl!.ONE);
		for (const mirror of [-1, 1]) {
			drawBursts(s, style, mirror);
			if (view.era === FINALE) drawLights(s, mirror);
		}
		gl!.disable(gl!.BLEND);
	};

	function drawEra(s: FrameState, view: EraView, quality: Quality) {
		const flight = view.era === FLIGHT ? s.flight : null;
		post.resize(quality);
		flight?.prepare(post.size, { mirror: quality.msaa, shadow: quality.bloom });
		const h = post.size[1];
		const scale = h / Math.max(1, canvas.clientHeight);
		const strip = {
			y: Math.round(h - view.to * scale),
			height: Math.ceil((view.to - view.from) * scale) + 1,
		};
		const { style } = ERAS[view.era];
		post.begin(quality, strip);
		if (flight) flight.draw(post.size);
		else if (view.era !== FLIGHT) drawNight(s, view, style);
		post.end(quality, strip, {
			style,
			time: s.time,
			load: s.load,
			horizon: (s.cam.horizon + 1) / 2,
			seam: view.from > 0 ? h - view.from * scale : 0,
			...flight?.screen,
		});
	}

	return {
		gl,
		draw(s: FrameState, quality: Quality) {
			for (const view of s.views) drawEra(s, view, quality);
		},
	};
}
