// Camera math, column-major 4x4 matrices as plain arrays (the layout WebGL wants).
// Ported from showcase.lab.bonis.de (rz2050).

export type Vec3 = readonly [number, number, number];
export type Mat4 = readonly number[];

export const identity: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
	const f = 1 / Math.tan(fovY / 2);
	const nf = 1 / (near - far);
	return [
		f / aspect,
		0,
		0,
		0,
		0,
		f,
		0,
		0,
		0,
		0,
		(far + near) * nf,
		-1,
		0,
		0,
		2 * far * near * nf,
		0,
	];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: Vec3): Vec3 => {
	const l = Math.hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

export function lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4 {
	const z = normalize(sub(eye, target));
	const x = normalize(cross(up, z));
	const y = cross(z, x);
	return [
		x[0],
		y[0],
		z[0],
		0,
		x[1],
		y[1],
		z[1],
		0,
		x[2],
		y[2],
		z[2],
		0,
		-dot(x, eye),
		-dot(y, eye),
		-dot(z, eye),
		1,
	];
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
	const out: number[] = [];
	for (let c = 0; c < 4; c++) {
		for (let r = 0; r < 4; r++) {
			let s = 0;
			for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
			out.push(s);
		}
	}
	return out;
}

export interface Projected {
	x: number;
	y: number;
	/** clip w: distance along the view direction */
	depth: number;
	visible: boolean;
}

/** World point to CSS pixels (y down) for a view-projection matrix. */
export function project(m: Mat4, p: Vec3, w: number, h: number): Projected {
	const cx = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
	const cy = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
	const cw = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
	if (cw <= 1e-6) return { x: 0, y: 0, depth: cw, visible: false };
	const nx = cx / cw;
	const ny = cy / cw;
	return {
		x: ((nx + 1) / 2) * w,
		y: ((1 - ny) / 2) * h,
		depth: cw,
		visible: Math.abs(nx) <= 1.05 && Math.abs(ny) <= 1.05,
	};
}
