// WebGL2 plumbing: programs, vertex arrays, and the frame (multisampled scene buffer, bloom at
// 1/2 and 1/8 resolution, tone map). Ported from showcase.lab.bonis.de (rz2050).
import { BLUR, BRIGHT, COMPOSE, QUAD_VERT } from './shaders.ts';

export type GL = WebGL2RenderingContext;

export function program(gl: GL, vert: string, frag: string) {
	const compile = (type: number, src: string) => {
		const s = gl.createShader(type)!;
		gl.shaderSource(s, src);
		gl.compileShader(s);
		if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? '');
		return s;
	};
	const p = gl.createProgram()!;
	gl.attachShader(p, compile(gl.VERTEX_SHADER, vert));
	gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
	gl.linkProgram(p);
	if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? '');
	const cache = new Map<string, WebGLUniformLocation | null>();
	const loc = (name: string) => {
		if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
		return cache.get(name)!;
	};
	return { p, loc };
}
export type Program = ReturnType<typeof program>;

/** Interleaved float attributes; `sizes` in location order. */
export function vertexArray(gl: GL, sizes: readonly number[], data: Float32Array | null) {
	const vao = gl.createVertexArray()!;
	const buffer = gl.createBuffer()!;
	gl.bindVertexArray(vao);
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
	const stride = sizes.reduce((a, b) => a + b, 0) * 4;
	let offset = 0;
	sizes.forEach((size, i) => {
		gl.enableVertexAttribArray(i);
		gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
		offset += size * 4;
	});
	gl.bindVertexArray(null);
	return { vao, buffer };
}

interface Target {
	fb: WebGLFramebuffer;
	tex: WebGLTexture;
	w: number;
	h: number;
}

function createTargets(gl: GL, format: number) {
	const undo: (() => void)[] = [];
	const target = (w: number, h: number): Target => {
		const tex = gl.createTexture()!;
		gl.bindTexture(gl.TEXTURE_2D, tex);
		for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
			gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
		for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
			gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
		gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
		const fb = gl.createFramebuffer()!;
		gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
		undo.push(
			() => gl.deleteTexture(tex),
			() => gl.deleteFramebuffer(fb),
		);
		return { fb, tex, w, h };
	};
	const multisampled = (w: number, h: number, samples: number) => {
		const fb = gl.createFramebuffer()!;
		gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
		for (const [attachment, kind] of [
			[gl.COLOR_ATTACHMENT0, format],
			[gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24],
		]) {
			const rb = gl.createRenderbuffer()!;
			gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
			gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, kind, w, h);
			gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, rb);
			undo.push(() => gl.deleteRenderbuffer(rb));
		}
		undo.push(() => gl.deleteFramebuffer(fb));
		return fb;
	};
	return { target, multisampled, dispose: () => undo.splice(0).forEach((f) => f()) };
}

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
