// The frame of the globe (multisampled scene buffer, bloom at 1/2 and 1/8 resolution, tone map).
// Ported from showcase.lab.bonis.de (rz2050).
import {
	createTargets,
	type GL,
	program,
	type Program,
	type Target,
	vertexArray,
} from '../greetings/webgl.ts';
import { BLUR, BRIGHT, COMPOSE, QUAD_VERT } from './shaders.ts';

export interface Quality {
	dpr: number;
	bloom: boolean;
	msaa: boolean;
}

/** begin() binds the scene buffer; end() resolves it, adds bloom and shows it. */
export function createFrame(gl: GL, canvas: HTMLCanvasElement) {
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
		// some GPUs cannot multisample float buffers: fall back to a plain one
		if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
			scene = made.multisampled(w, h, 0);
		const by = (n: number) => made.target(Math.ceil(w / n), Math.ceil(h / n));
		targets = [by(1), by(2), by(2), by(8), by(8)];
	}

	function pass(prog: Program, out: Target | null, src?: Target, dir?: [number, number]) {
		gl.useProgram(prog.p);
		gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
		const [w, h] = out ? [out.w, out.h] : size;
		gl.viewport(0, 0, w, h);
		gl.uniform2f(prog.loc('uTexel'), 1 / w, 1 / h);
		if (dir) gl.uniform2f(prog.loc('uDir'), ...dir);
		if (src) {
			gl.activeTexture(gl.TEXTURE0);
			gl.bindTexture(gl.TEXTURE_2D, src.tex);
			gl.uniform1i(prog.loc('uSrc'), 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		}
	}

	function blurInto(a: Target, b: Target) {
		pass(blur, b, a, [1 / a.w, 0]);
		pass(blur, a, b, [0, 1 / b.h]);
	}

	return {
		quad,
		get size() {
			return size;
		},
		begin(q: Quality) {
			resize(q);
			gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
			gl.viewport(0, 0, size[0], size[1]);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		},
		end(q: Quality) {
			const [full, halfA, halfB, eighthA, eighthB] = targets;
			const [w, h] = size;
			gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene);
			gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, full.fb);
			gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
			gl.bindVertexArray(quad);
			if (q.bloom) {
				pass(bright, halfA, full);
				blurInto(halfA, halfB);
				pass(blur, eighthA, halfA, [0, 0]);
				blurInto(eighthA, eighthB);
			}
			pass(compose, null);
			[full, halfA, eighthA].forEach((t, unit) => {
				gl.activeTexture(gl.TEXTURE0 + unit);
				gl.bindTexture(gl.TEXTURE_2D, t.tex);
				gl.uniform1i(compose.loc(['uScene', 'uBloomA', 'uBloomB'][unit]), unit);
			});
			gl.uniform1f(compose.loc('uBloom'), q.bloom ? 1 : 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		},
	};
}
