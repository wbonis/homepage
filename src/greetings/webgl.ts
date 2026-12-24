// WebGL2 plumbing for the greeting pages: programs, vertex arrays, render targets.
// Ported from showcase.lab.bonis.de (rz2050).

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

export interface Target {
	fb: WebGLFramebuffer;
	tex: WebGLTexture;
	w: number;
	h: number;
}

export function createTargets(gl: GL, format: number) {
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
