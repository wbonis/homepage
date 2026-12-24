// The view across the river. Narrow screens see less of the city and more of the sky; the
// horizon is given as a height on the screen, so texts and picture fit together everywhere.
import { lookAt, type Mat4, multiply, perspective, type Vec3 } from '../greetings/mat.ts';
import { LIGHT, ramp } from './timeline.ts';

export interface Camera {
	viewProj: Mat4;
	eye: Vec3;
	right: Vec3;
	up: Vec3;
	forward: Vec3;
	/** tan(half the vertical field of view) */
	tan: number;
	aspect: number;
	/** height of the horizon, -1 bottom .. 1 top */
	horizon: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** `along`: 0..1 through the eras before the last; `light`: progress of the last one. */
export function cameraAt(along: number, light: number, aspect: number, sway: number): Camera {
	const wide = Math.min(1, Math.max(0, (aspect - 0.5) / 1.1));
	const tan = mix(0.6, 0.39, wide);
	const up = ramp(LIGHT.rise, LIGHT.hush, light);
	const horizon = mix(mix(-0.2, -0.36, wide), mix(-0.44, -0.62, wide), up);
	const dist = mix(118, 96, ramp(0, 1, along)) + up * 8;
	const eye: Vec3 = [sway * 3 + mix(-5, 3, along), mix(4.5, 7.5, along), dist];
	const pitch = Math.atan(-horizon * tan);
	const [s, c] = [Math.sin(pitch), Math.cos(pitch)];
	const forward: Vec3 = [0, s, -c];
	const target: Vec3 = [eye[0], eye[1] + s, eye[2] - c];
	const viewProj = multiply(
		perspective(2 * Math.atan(tan), aspect, 1, 500),
		lookAt(eye, target, [0, 1, 0]),
	);
	return { viewProj, eye, right: [1, 0, 0], up: [0, c, s], forward, tan, aspect, horizon };
}

/** The point behind a spot on the screen (-1..1, y up) at depth z in the world. */
export function pointAt(cam: Camera, nx: number, ny: number, z: number): Vec3 {
	const [x, y] = [nx * cam.tan * cam.aspect, ny * cam.tan];
	const dir = [0, 1, 2].map((i) => cam.forward[i] + cam.right[i] * x + cam.up[i] * y);
	const t = (z - cam.eye[2]) / dir[2];
	return [cam.eye[0] + dir[0] * t, cam.eye[1] + dir[1] * t, z];
}
