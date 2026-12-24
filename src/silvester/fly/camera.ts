// The camera behind the plane, and the matrices of plane and sun.
import { lookAt, type Mat4, multiply, perspective, type Vec3 } from '../../greetings/mat.ts';
import type { Camera } from '../camera.ts';
import { heading, type Plane } from './flight.ts';

const cross = (a: Vec3, b: Vec3): Vec3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t,
];

export interface Chase {
	/** camera, seen from the plane: it swings behind, but keeps up at any speed */
	offset: Vec3;
	eye: Vec3;
	look: Vec3;
	tilt: number;
	/** 0..1: how much faster than cruising */
	rush: number;
}

export function chaseStart(p: Plane): Chase {
	const f = heading(p);
	const offset: Vec3 = [-f[0] * 27, 7, -f[2] * 27];
	return {
		offset,
		eye: plus(p.at, offset),
		look: p.at,
		tilt: 0,
		rush: 0,
	};
}

/** `away`: 1 on wide screens, more on narrow ones, so the wings fit */
export function follow(c: Chase, p: Plane, dt: number, orbit = 0, away = 1): Chase {
	const f = heading({ yaw: p.yaw + orbit, pitch: p.pitch * 0.55 });
	const back = 27 * away + c.rush * 6;
	const goal: Vec3 = [-f[0] * back, -f[1] * back + 6.6 * away, -f[2] * back];
	const g = heading(p);
	const ahead: Vec3 = [p.at[0] + g[0] * 14, p.at[1] + g[1] * 14 + 2.2, p.at[2] + g[2] * 14];
	const near = 1 - Math.exp(-dt * 5.5);
	const offset = blend(c.offset, goal, near);
	const eye = plus(p.at, offset);
	return {
		offset,
		eye: [eye[0], Math.max(1.6, eye[1]), eye[2]],
		look: ahead,
		tilt: c.tilt + (p.roll * 0.3 - c.tilt) * near,
		rush: c.rush + (Math.max(0, (p.speed - 62) / 60) - c.rush) * near,
	};
}

export function flightCamera(c: Chase, aspect: number): Camera {
	const forward = unit([c.look[0] - c.eye[0], c.look[1] - c.eye[1], c.look[2] - c.eye[2]]);
	const [s, k] = [Math.sin(c.tilt), Math.cos(c.tilt)];
	const flat = unit(cross(forward, [0, 1, 0]));
	const over = cross(flat, forward);
	const up: Vec3 = [
		over[0] * k + flat[0] * s,
		over[1] * k + flat[1] * s,
		over[2] * k + flat[2] * s,
	];
	const right = cross(forward, up);
	const tan = (aspect < 1 ? 0.72 : 0.52) + c.rush * 0.13;
	const target: Vec3 = [c.eye[0] + forward[0], c.eye[1] + forward[1], c.eye[2] + forward[2]];
	const viewProj = multiply(
		perspective(2 * Math.atan(tan), aspect, 1, 15000),
		lookAt(c.eye, target, up),
	);
	return { viewProj, eye: c.eye, right, up, forward, tan, aspect, horizon: 0 };
}

export function planeMatrix(p: Plane): Mat4 {
	const f = heading(p);
	const side: Vec3 = [Math.cos(p.yaw), 0, Math.sin(p.yaw)];
	const over = cross(side, f);
	const [s, c] = [Math.sin(p.roll), Math.cos(p.roll)];
	const right = side.map((v, i) => v * c - over[i] * s);
	const up = over.map((v, i) => v * c + side[i] * s);
	return [...right, 0, ...up, 0, -f[0], -f[1], -f[2], 0, ...p.at, 1];
}

/** View of the sun on the part of the city around `center`, in steps of whole shadow pixels */
export function sunMatrix(center: Vec3, sun: Vec3, half: number, pixels: number): Mat4 {
	const x = unit(cross([0, 1, 0], sun));
	const y = cross(sun, x);
	const step = (half * 2) / pixels;
	const snap = (v: number) => Math.round(v / step) * step;
	const [a, b, d] = [snap(dot(center, x)), snap(dot(center, y)), dot(center, sun)];
	const at = [0, 1, 2].map((i) => x[i] * a + y[i] * b + sun[i] * d) as unknown as Vec3;
	const eye: Vec3 = [at[0] + sun[0] * 900, at[1] + sun[1] * 900, at[2] + sun[2] * 900];
	const [near, far] = [1, 1800];
	const box = [
		1 / half,
		0,
		0,
		0,
		0,
		1 / half,
		0,
		0,
		0,
		0,
		-2 / (far - near),
		0,
		0,
		0,
		-(far + near) / (far - near),
		1,
	];
	return multiply(box, lookAt(eye, at, [0, 1, 0]));
}

/** Clip position of the sun: x, y on the screen (0..1), z = 1 in front of the camera */
export function sunOnScreen(cam: Camera, sun: Vec3): Vec3 {
	const depth = dot(sun, cam.forward);
	if (depth < 0.05) return [0, 0, 0];
	const x = dot(sun, cam.right) / depth / (cam.tan * cam.aspect);
	const y = dot(sun, cam.up) / depth / cam.tan;
	return [x * 0.5 + 0.5, y * 0.5 + 0.5, Math.max(Math.abs(x), Math.abs(y)) < 1.3 ? 1 : 0];
}
