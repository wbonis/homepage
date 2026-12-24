// WebGL plumbing of the flight scene: instanced layers, shadow map and mirror image.
import type { GL } from '../../greetings/webgl.ts';

/** A mesh, drawn once per instance. Attribute locations: first those of the mesh. */
export function createLayer(
	gl: GL,
	mesh: Float32Array,
	sizes: readonly number[],
	instances: Float32Array,
	perInstance: readonly number[],
	usage: number = gl.STATIC_DRAW,
) {
	const vao = gl.createVertexArray()!;
	gl.bindVertexArray(vao);
	const attach = (
		data: Float32Array,
		list: readonly number[],
		first: number,
		divisor: number,
		use: number,
	) => {
		const buffer = gl.createBuffer()!;
		gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
		gl.bufferData(gl.ARRAY_BUFFER, data, use);
		const stride = list.reduce((a, b) => a + b, 0);
		let offset = 0;
		list.forEach((size, i) => {
			gl.enableVertexAttribArray(first + i);
			gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride * 4, offset * 4);
			gl.vertexAttribDivisor(first + i, divisor);
			offset += size;
		});
		return { buffer, stride };
	};
	const { stride } = attach(mesh, sizes, 0, 0, gl.STATIC_DRAW);
	const extra = attach(instances, perInstance, sizes.length, 1, usage);
	gl.bindVertexArray(null);
	const vertices = mesh.length / stride;
	const count = instances.length / extra.stride;
	return {
		draw() {
			gl.bindVertexArray(vao);
			gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices, count);
		},
		move(data: Float32Array) {
			gl.bindBuffer(gl.ARRAY_BUFFER, extra.buffer);
			gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
		},
	};
}
export type Layer = ReturnType<typeof createLayer>;

export const SHADOW_SIZE = 2048;

export function createShadowMap(gl: GL) {
	const tex = gl.createTexture()!;
	gl.bindTexture(gl.TEXTURE_2D, tex);
	gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
	for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
		gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
	for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
		gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
	const fb = gl.createFramebuffer()!;
	gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
	gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
	gl.drawBuffers([gl.NONE]);
	gl.readBuffer(gl.NONE);
	return { tex, fb };
}

/** The city upside down, at half the size: what the water shows */
export function createMirror(gl: GL) {
	const format = gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8;
	const fb = gl.createFramebuffer()!;
	const depth = gl.createRenderbuffer()!;
	let tex: WebGLTexture | null = null;
	let size: [number, number] = [0, 0];
	return {
		get tex() {
			return tex;
		},
		begin(w: number, h: number) {
			const next: [number, number] = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
			gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
			if (next[0] !== size[0] || next[1] !== size[1]) {
				size = next;
				gl.deleteTexture(tex);
				tex = gl.createTexture();
				gl.bindTexture(gl.TEXTURE_2D, tex);
				gl.texStorage2D(gl.TEXTURE_2D, 1, format, ...size);
				for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
					gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
				for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
					gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
				gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
				gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
				gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, ...size);
				gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
			}
			gl.viewport(0, 0, ...size);
			gl.clearColor(0, 0, 0, 0);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		},
	};
}

/** A block with round corners: corner -1/1 and direction, then height 0/1 and 1 = roof */
export function blockMesh(): Float32Array {
	const [out, steps]: [number[], number] = [[], 3];
	const ring = [
		[1, 1],
		[-1, 1],
		[-1, -1],
		[1, -1],
	].flatMap(([x, z], corner) =>
		Array.from({ length: steps + 1 }, (_, i) => {
			const a = ((corner + i / steps) * Math.PI) / 2;
			return [x, z, Math.cos(a), Math.sin(a)];
		}),
	);
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length];
		for (const [p, y] of [
			[a, 0],
			[b, 0],
			[b, 1],
			[a, 0],
			[b, 1],
			[a, 1],
		] as const)
			out.push(...p, y, 0);
		if (i > 0 && i < ring.length - 1) for (const p of [ring[0], a, b]) out.push(...p, 1, 1);
	});
	return new Float32Array(out);
}

export function palmMesh(): Float32Array {
	const out: number[] = [];
	const patch = (
		a: readonly number[],
		b: readonly number[],
		y0: number,
		y1: number,
		leaf: number,
	) => {
		const p = (s: readonly number[], y: number) => [s[0], y, s[1], leaf];
		for (const v of [p(a, y0), p(b, y0), p(b, y1), p(a, y0), p(b, y1), p(a, y1)]) out.push(...v);
	};
	const turn = Math.PI * 2;
	for (let k = 0; k < 5; k++)
		for (let i = 0; i < 4; i++)
			patch([(k / 5) * turn, 0], [((k + 1) / 5) * turn, 0], i / 4, (i + 1) / 4, 0);
	for (let f = 0; f < 13; f++)
		for (const side of [-1, 1])
			for (let i = 0; i < 5; i++)
				patch([(f / 13) * turn, 0], [(f / 13) * turn, side], i / 5, (i + 1) / 5, 1);
	return new Float32Array(out);
}
