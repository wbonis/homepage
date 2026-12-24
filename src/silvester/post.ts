// Buffers and the last step: scene (multisampled) -> resolved -> bloom -> the screen of the era.
// Everything is limited to the strip of the screen that belongs to the era.
import type { Vec3 } from '../greetings/mat.ts';
import {
	createTargets,
	type GL,
	program,
	type Program,
	type Target,
	vertexArray,
} from '../greetings/webgl.ts';
import { BLUR, BRIGHT, COMPOSE, QUAD_VERT } from './shaders-post.ts';

export interface Quality {
	dpr: number;
	bloom: boolean;
	msaa: boolean;
}

export interface Strip {
	/** device pixels from the bottom */
	y: number;
	height: number;
}

export interface Screen {
	style: number;
	time: number;
	/** share of the videotex picture that has arrived */
	load: number;
	/** 0..1 from the bottom */
	horizon: number;
	/** upper edge of this era in pixels from the bottom, 0 = not on the screen */
	seam: number;
	/** flight only: place of the sun on the screen, z 0 = not visible */
	sun?: Vec3;
	/** flight only: 0..1 */
	rush?: number;
	/** flight only: 0..1, more glow at night */
	night?: number;
}

const NO_SUN: Vec3 = [0, 0, 0];
const usesBloom = (style: number) => [2, 4, 5, 8, 9, 10].includes(style);

export function createPost(gl: GL, canvas: HTMLCanvasElement) {
	const format = gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8;
	const bright = program(gl, QUAD_VERT, BRIGHT);
	const blur = program(gl, QUAD_VERT, BLUR);
	const compose = program(gl, QUAD_VERT, COMPOSE);
	const quad = vertexArray(gl, [2], new Float32Array([-1, -1, 3, -1, -1, 3])).vao;
	const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
	const made = createTargets(gl, format);
	let key = '';
	let size: [number, number] = [1, 1];
	let scene: WebGLFramebuffer | null = null;
	let targets: Target[] = [];

	function resize(q: Quality) {
		const w = Math.max(1, Math.round(canvas.clientWidth * q.dpr));
		const h = Math.max(1, Math.round(canvas.clientHeight * q.dpr));
		if (key === `${w}/${h}/${q.msaa}`) return;
		key = `${w}/${h}/${q.msaa}`;
		size = [w, h];
		canvas.width = w;
		canvas.height = h;
		made.dispose();
		scene = made.multisampled(w, h, q.msaa ? samples : 0);
		if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
			scene = made.multisampled(w, h, 0);
		const by = (n: number) => made.target(Math.ceil(w / n), Math.ceil(h / n));
		targets = [by(1), by(2), by(2), by(8), by(8), by(28), by(28)];
	}

	function pass(prog: Program, out: Target, src: Target, dir: [number, number]) {
		gl.useProgram(prog.p);
		gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
		gl.viewport(0, 0, out.w, out.h);
		gl.uniform2f(prog.loc('uTexel'), 1 / out.w, 1 / out.h);
		gl.uniform2f(prog.loc('uDir'), ...dir);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, src.tex);
		gl.uniform1i(prog.loc('uSrc'), 0);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	function bloom() {
		const [full, halfA, halfB, eighthA, eighthB, wideA, wideB] = targets;
		pass(bright, halfA, full, [0, 0]);
		for (const [from, a, b] of [
			[null, halfA, halfB],
			[halfA, eighthA, eighthB],
			[eighthA, wideA, wideB],
		] as const) {
			if (from) pass(blur, a, from, [0, 0]);
			pass(blur, b, a, [1 / a.w, 0]);
			pass(blur, a, b, [0, 1 / b.h]);
		}
	}

	return {
		quad,
		get size() {
			return size;
		},
		resize,
		begin(q: Quality, strip: Strip) {
			resize(q);
			gl.disable(gl.SCISSOR_TEST);
			gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
			gl.viewport(0, 0, ...size);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			gl.enable(gl.SCISSOR_TEST);
			gl.scissor(0, strip.y, size[0], strip.height);
		},
		end(q: Quality, strip: Strip, s: Screen) {
			const [w, h] = size;
			gl.disable(gl.SCISSOR_TEST);
			gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene);
			gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets[0].fb);
			gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
			gl.bindVertexArray(quad);
			const glow = q.bloom && usesBloom(s.style);
			if (glow) bloom();
			gl.enable(gl.SCISSOR_TEST);
			gl.scissor(0, strip.y, w, strip.height);
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			gl.viewport(0, 0, w, h);
			gl.useProgram(compose.p);
			['uScene', 'uBloomA', 'uBloomB', 'uBloomC'].forEach((name, unit) => {
				gl.activeTexture(gl.TEXTURE0 + unit);
				gl.bindTexture(gl.TEXTURE_2D, targets[[0, 1, 3, 5][unit]].tex);
				gl.uniform1i(compose.loc(name), unit);
			});
			gl.uniform2f(compose.loc('uSize'), w, h);
			gl.uniform1i(compose.loc('uStyle'), s.style);
			gl.uniform1f(compose.loc('uTime'), s.time);
			gl.uniform1f(compose.loc('uBloom'), glow ? 1 : 0);
			gl.uniform1f(compose.loc('uLoad'), s.load);
			gl.uniform1f(compose.loc('uHorizon'), s.horizon);
			gl.uniform1f(compose.loc('uSeam'), s.seam);
			gl.uniform1f(compose.loc('uDpr'), q.dpr);
			gl.uniform3f(compose.loc('uSun'), ...(s.sun ?? NO_SUN));
			gl.uniform1f(compose.loc('uRush'), s.rush ?? 0);
			gl.uniform1f(compose.loc('uNight'), s.night ?? 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			gl.disable(gl.SCISSOR_TEST);
		},
	};
}
