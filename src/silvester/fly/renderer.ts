// Draws the coast city: shadow map and mirror image first, then the scene into the buffer that
// post.ts has bound. Glow, sun rays and film look follow there (style 10).
import { identity, type Mat4, multiply, type Vec3 } from '../../greetings/mat.ts';
import { type GL, program, type Program, vertexArray } from '../../greetings/webgl.ts';
import type { Rocket } from '../bursts.ts';
import type { Camera } from '../camera.ts';
import { QUAD_VERT } from '../shaders.ts';
import { BURST_VERT, POINT_FRAG, TRAIL } from '../shaders-sparks.ts';
import { sunMatrix } from './camera.ts';
import type { Sky } from './day.ts';
import type { Obstacles } from './flight.ts';
import {
	blockMesh,
	createLayer,
	createMirror,
	createShadowMap,
	type Layer,
	palmMesh,
	SHADOW_SIZE,
} from './layers.ts';
import * as mesh from './meshes.ts';
import { RING_R, RINGS } from './route.ts';
import { createBoats, createTraffic, plantPalms, plantTrees, plantUmbrellas } from './scatter.ts';
import { GROUND_FRAG, GROUND_VERT, WAKES } from './shaders-ground.ts';
import { SKY_FRAG } from './shaders-light.ts';
import {
	PALM_FRAG,
	PALM_VERT,
	PROP_FRAG,
	PROP_VERT,
	SIGN_FRAG,
	SIGN_VERT,
} from './shaders-props.ts';
import { BLOCK_FRAG, BLOCK_VERT, DEPTH_FRAG } from './shaders-town.ts';
import { airshipMesh, paintSigns, signMesh } from './signs.ts';
import { type Block, WHEEL_AT } from './town.ts';

const STARS = 170;
const STYLE = 10;
const FIREWORK_UNIT = 4.2;
const SHADOW_HALF = 330;
const UNIT = { shadow: 5, mirror: 6, signs: 7 };

export interface FlightFrame {
	cam: Camera;
	/** plane as matrix, and where it is */
	model: Mat4;
	at: Vec3;
	sky: Sky;
	time: number;
	rockets: readonly Rocket[];
	lamps: Float32Array;
	lampColors: Float32Array;
	/** x, y, z, yaw, scale, color per ring; scale 0 = collected */
	rings: Float32Array;
	/** x, z, yaw, strength of the plane's own wake */
	wake: readonly [number, number, number, number];
}

export interface Detail {
	mirror: boolean;
	shadow: boolean;
}

const at = (x: number, y: number, z: number, turn = 0): Mat4 => {
	const [s, c] = [Math.sin(turn), Math.cos(turn)];
	return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, y, z, 1];
};
const spin = (x: number, y: number, z: number, a: number): Mat4 => {
	const [s, c] = [Math.sin(a), Math.cos(a)];
	return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x, y, z, 1];
};
const single = (paint: Vec3 = [1, 1, 1]) => new Float32Array([0, 0, 0, 0, 1, ...paint]);

function buildLayers(gl: GL, blocks: readonly Block[], hit: Obstacles, share: number) {
	const PROP = [3, 3, 4];
	const EACH = [4, 4];
	const prop = (m: Float32Array, list: Float32Array = single(), usage: number = gl.STATIC_DRAW) =>
		createLayer(gl, m, PROP, list, EACH, usage);
	const town = new Float32Array(
		blocks.flatMap((b) => [b.x, b.y, b.z, b.w, b.h, b.d, b.kind, b.seed, b.round, b.tint]),
	);
	const moving = gl.DYNAMIC_DRAW;
	return {
		town: createLayer(gl, blockMesh(), [4, 2], town, [3, 3, 4]),
		palms: createLayer(gl, palmMesh(), [4], plantPalms(hit, share), [4]),
		trees: prop(mesh.treeMesh(), plantTrees(hit, share)),
		umbrellas: prop(mesh.umbrellaMesh(), plantUmbrellas(share)),
		landmarks: prop(mesh.landmarkMesh()),
		wheel: prop(mesh.wheelMesh()),
		plane: prop(mesh.planeMesh()),
		propeller: prop(mesh.propellerMesh()),
		cars: prop(mesh.carMesh(), new Float32Array(Math.round(460 * share) * 8), moving),
		boats: prop(mesh.boatMesh(), new Float32Array(8 * 8), moving),
		rings: prop(mesh.ringMesh(RING_R), new Float32Array(RINGS.length * 8), moving),
		signs: createLayer(gl, signMesh(), [3, 3, 2], new Float32Array(1), [1]),
		airship: createLayer(gl, airshipMesh(), [3, 3, 2], new Float32Array(1), [1]),
	};
}

function signTexture(gl: GL) {
	const tex = gl.createTexture();
	paintSigns((canvas) => {
		gl.activeTexture(gl.TEXTURE0 + UNIT.signs);
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
		gl.generateMipmap(gl.TEXTURE_2D);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
	});
	return tex;
}

export function createFlightRenderer(
	gl: GL,
	blocks: readonly Block[],
	hit: Obstacles,
	share: number,
) {
	const programs = {
		sky: program(gl, QUAD_VERT, SKY_FRAG),
		ground: program(gl, GROUND_VERT, GROUND_FRAG),
		town: program(gl, BLOCK_VERT, BLOCK_FRAG),
		townDepth: program(gl, BLOCK_VERT, DEPTH_FRAG),
		prop: program(gl, PROP_VERT, PROP_FRAG),
		propDepth: program(gl, PROP_VERT, DEPTH_FRAG),
		palm: program(gl, PALM_VERT, PALM_FRAG),
		palmDepth: program(gl, PALM_VERT, DEPTH_FRAG),
		sign: program(gl, SIGN_VERT, SIGN_FRAG),
		signDepth: program(gl, SIGN_VERT, DEPTH_FRAG),
		burst: program(gl, BURST_VERT, POINT_FRAG),
	};
	const layers = buildLayers(gl, blocks, hit, share);
	const quad = vertexArray(
		gl,
		[2],
		new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
	).vao;
	const triangle = vertexArray(gl, [2], new Float32Array([-1, -1, 3, -1, -1, 3])).vao;
	const empty = gl.createVertexArray();
	const shadowMap = createShadowMap(gl);
	const mirror = createMirror(gl);
	const signs = signTexture(gl);
	const traffic = createTraffic(Math.round(460 * share));
	const boats = createBoats();
	const wakes = new Float32Array(WAKES * 4);
	let shadowProj: Mat4 = identity;
	let mirrored = false;

	function use(p: Program, s: FlightFrame, viewProj: Mat4, flip = 1) {
		gl.useProgram(p.p);
		gl.uniformMatrix4fv(p.loc('uViewProj'), false, viewProj as number[]);
		gl.uniform1f(p.loc('uFlip'), flip);
		gl.uniform1f(p.loc('uTime'), s.time);
	}

	function light(p: Program, s: FlightFrame) {
		const { sky, cam } = s;
		for (const [name, v] of [
			['uEye', cam.eye],
			['uSun', sky.sun],
			['uSunColor', sky.sunColor],
			['uZenith', sky.zenith],
			['uHorizon', sky.horizon],
			['uGlow', sky.glow],
			['uAmbient', sky.ambient],
		] as const)
			gl.uniform3f(p.loc(name), ...v);
		gl.uniform1f(p.loc('uNight'), sky.night);
		gl.uniform1f(p.loc('uHaze'), sky.haze);
		gl.uniform1i(p.loc('uShadow'), UNIT.shadow);
		gl.uniformMatrix4fv(p.loc('uShadowProj'), false, shadowProj as number[]);
		gl.uniform4fv(p.loc('uFlash[0]'), s.lamps);
		gl.uniform3fv(p.loc('uFlashColor[0]'), s.lampColors);
	}

	function drawProps(p: Program, s: FlightFrame, low: boolean) {
		const put = (layer: Layer, model: Mat4, gloss: number) => {
			gl.uniformMatrix4fv(p.loc('uModel'), false, model as number[]);
			gl.uniform1f(p.loc('uGloss'), gloss);
			layer.draw();
		};
		put(layers.landmarks, identity, 0.25);
		put(layers.wheel, spin(...WHEEL_AT, s.time * 0.09), 0.2);
		put(layers.plane, s.model, 0.55);
		put(layers.propeller, multiply(s.model, spin(0, 0, 0, s.time * 31)), 0.3);
		put(layers.boats, identity, 0.5);
		if (low) return;
		put(layers.trees, identity, 0);
		put(layers.umbrellas, identity, 0);
		put(layers.cars, identity, 0.7);
		put(layers.rings, identity, 0);
	}

	function drawSigns(p: Program, s: FlightFrame) {
		gl.uniform1i(p.loc('uSigns'), UNIT.signs);
		gl.uniformMatrix4fv(p.loc('uModel'), false, identity as number[]);
		layers.signs.draw();
		const a = s.time * 0.035;
		const model = at(
			-420 + Math.cos(a) * 260,
			175,
			150 + Math.sin(a) * 420,
			Math.atan2(-Math.sin(a) * 260, -Math.cos(a) * 420),
		);
		gl.uniformMatrix4fv(p.loc('uModel'), false, model as number[]);
		layers.airship.draw();
	}

	/** Everything that stands: `flip` -1 for the mirror image, `low` leaves out small things */
	function drawSolid(s: FlightFrame, flip: number, low: boolean) {
		const { viewProj } = s.cam;
		const lit = (p: Program) => {
			use(p, s, viewProj, flip);
			light(p, s);
			return p;
		};
		lit(programs.town);
		layers.town.draw();
		drawProps(lit(programs.prop), s, low);
		drawSigns(lit(programs.sign), s);
		if (low) return;
		lit(programs.palm);
		layers.palms.draw();
	}

	function drawShadows(s: FlightFrame) {
		const { eye, forward } = s.cam;
		const center: Vec3 = [eye[0] + forward[0] * 230, 0, eye[2] + forward[2] * 230];
		shadowProj = sunMatrix(center, s.sky.sun, SHADOW_HALF, SHADOW_SIZE);
		gl.bindFramebuffer(gl.FRAMEBUFFER, shadowMap.fb);
		gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
		gl.clear(gl.DEPTH_BUFFER_BIT);
		if (s.sky.sun[1] < 0.01) return;
		gl.enable(gl.POLYGON_OFFSET_FILL);
		gl.polygonOffset(1.5, 3);
		use(programs.townDepth, s, shadowProj);
		layers.town.draw();
		use(programs.propDepth, s, shadowProj);
		drawProps(programs.propDepth, s, false);
		use(programs.palmDepth, s, shadowProj);
		layers.palms.draw();
		use(programs.signDepth, s, shadowProj);
		drawSigns(programs.signDepth, s);
		gl.disable(gl.POLYGON_OFFSET_FILL);
	}

	function moveThings(s: FlightFrame) {
		layers.cars.move(traffic(s.time));
		const fleet = boats(s.time);
		layers.boats.move(fleet);
		layers.rings.move(s.rings);
		wakes.set(s.wake, 0);
		for (let i = 0; i < 8; i++)
			wakes.set([fleet[i * 8], fleet[i * 8 + 2], fleet[i * 8 + 3], 0.9], (i + 1) * 4);
	}

	function bindTextures() {
		for (const [unit, tex] of [
			[UNIT.shadow, shadowMap.tex],
			[UNIT.mirror, mirror.tex],
			[UNIT.signs, signs],
		] as const) {
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, tex);
		}
	}

	function drawGround(s: FlightFrame, size: readonly [number, number]) {
		const p = programs.ground;
		use(p, s, s.cam.viewProj);
		light(p, s);
		gl.uniform4fv(p.loc('uWakes[0]'), wakes);
		gl.uniform1i(p.loc('uMirror'), UNIT.mirror);
		gl.uniform1f(p.loc('uMirrored'), mirrored ? 1 : 0);
		gl.uniform2f(p.loc('uSize'), ...size);
		gl.bindVertexArray(quad);
		gl.drawArrays(gl.TRIANGLES, 0, 6);
	}

	function drawSky(s: FlightFrame, size: readonly [number, number]) {
		const p = programs.sky;
		use(p, s, s.cam.viewProj);
		light(p, s);
		gl.uniform2f(p.loc('uSize'), ...size);
		gl.uniform3f(p.loc('uRight'), ...s.cam.right);
		gl.uniform3f(p.loc('uUp'), ...s.cam.up);
		gl.uniform3f(p.loc('uForward'), ...s.cam.forward);
		gl.uniform1f(p.loc('uTan'), s.cam.tan);
		gl.bindVertexArray(triangle);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	function drawRockets(s: FlightFrame, size: readonly [number, number]) {
		const p = programs.burst;
		use(p, s, s.cam.viewProj);
		gl.uniform1i(p.loc('uStyle'), STYLE);
		gl.uniform1f(p.loc('uScale'), size[1] / (2 * s.cam.tan));
		gl.uniform1f(p.loc('uUnit'), FIREWORK_UNIT);
		gl.bindVertexArray(empty);
		gl.enable(gl.BLEND);
		gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
		gl.depthMask(false);
		gl.uniform1f(p.loc('uMirror'), 1);
		for (const r of s.rockets) {
			gl.uniform3f(p.loc('uFrom'), ...r.at);
			gl.uniform3f(p.loc('uColorA'), ...r.colors[0]);
			gl.uniform3f(p.loc('uColorB'), ...r.colors[1]);
			gl.uniform1f(p.loc('uAge'), r.age);
			gl.uniform1f(p.loc('uSeed'), r.seed);
			gl.uniform1f(p.loc('uPower'), r.power);
			gl.uniform1i(p.loc('uShape'), r.shape);
			gl.drawArrays(gl.POINTS, 0, STARS * TRAIL);
		}
		gl.depthMask(true);
		gl.disable(gl.BLEND);
	}

	return {
		/** Shadow map and mirror image; call before the scene buffer is bound. */
		prepare(s: FlightFrame, size: readonly [number, number], detail: Detail) {
			moveThings(s);
			gl.disable(gl.SCISSOR_TEST);
			gl.enable(gl.DEPTH_TEST);
			bindTextures();
			if (detail.shadow) drawShadows(s);
			mirrored = detail.mirror;
			if (mirrored) {
				mirror.begin(...size);
				bindTextures();
				drawSolid(s, -1, true);
			}
			gl.disable(gl.DEPTH_TEST);
		},
		draw(s: FlightFrame, size: readonly [number, number]) {
			bindTextures();
			drawSky(s, size);
			gl.enable(gl.DEPTH_TEST);
			drawSolid(s, 1, false);
			drawGround(s, size);
			drawRockets(s, size);
			gl.disable(gl.DEPTH_TEST);
		},
	};
}
export type FlightRenderer = ReturnType<typeof createFlightRenderer>;
