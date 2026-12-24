// Looking at the globe: turning in every direction, zoom, and flying to a house. The camera
// circles the globe; for the viewer it is the globe that turns, so gravity points down on the
// screen and the snow falls into the dome when the globe is upside down.
import { lookAt, multiply, perspective, type Mat4, type Vec3 } from '../greetings/mat.ts';

export const TAN = Math.tan(0.28);
export const PITCH = 0.36;
export const MAX_ZOOM = 4;
const FULL = Math.PI * 2;
/** Let go upside down: the globe puts itself back on its feet after this many seconds */
const BACK_AFTER = 9;

const ease = (from: number, to: number, dt: number, speed: number) =>
	from + (to - from) * (1 - Math.exp(-dt * speed));
const nearest = (goal: number, to: number) => goal + Math.round((to - goal) / FULL) * FULL;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface View {
	viewProj: Mat4;
	eye: Vec3;
	right: Vec3;
	up: Vec3;
	forward: Vec3;
}

export function viewFrom(at: Vec3, yaw: number, pitch: number, dist: number, aspect: number): View {
	const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
	const back: Vec3 = [sy * cp, sp, cy * cp];
	const up: Vec3 = [-sy * sp, cp, -cy * sp];
	const eye: Vec3 = [at[0] + back[0] * dist, at[1] + back[1] * dist, at[2] + back[2] * dist];
	const viewProj = multiply(perspective(0.56, aspect, 1, 140), lookAt(eye, at, up));
	return { viewProj, eye, right: [cy, 0, -sy], up, forward: [-back[0], -back[1], -back[2]] };
}

export function createCamera(calm: boolean) {
	let [yaw, pitch, zoom] = [0.2, PITCH, 1];
	let [wantYaw, wantPitch, wantZoom] = [yaw, pitch, zoom];
	let at: Vec3 = [0, -0.35, 0];
	let focus: Vec3 | null = null;
	let held = false;
	let idle = 0;

	const tilt = () => pitch - PITCH;

	function aim(): Vec3 {
		if (focus) return [focus[0] * 0.8, focus[1] + 0.9, focus[2] * 0.8];
		// zooming in goes to the village, or to the bottom plate when the globe is on its head
		const near = (wantZoom - 1) / (MAX_ZOOM - 1);
		const k = clamp(near * 2, 0, 1);
		if (Math.cos(tilt()) < -0.3) return [0, -0.35 - 2.6 * k, 0];
		// toward the houses in front; turning then walks along the ring of houses
		const front = 2.5 * k;
		return [Math.sin(yaw) * front, -0.35 - 0.6 * k, Math.cos(yaw) * front];
	}

	return {
		get yaw() {
			return yaw;
		},
		get tilt() {
			return tilt();
		},
		get zoom() {
			return zoom;
		},
		get upsideDown() {
			return Math.cos(tilt()) < -0.35;
		},
		/** Gravity in the globe: always down on the screen */
		get down(): Vec3 {
			const [s, c] = [Math.sin(tilt()), Math.cos(tilt())];
			return [Math.sin(yaw) * s, -c, Math.cos(yaw) * s];
		},
		step(dt: number) {
			idle = held ? 0 : idle + dt;
			if (focus) {
				wantYaw = nearest(Math.atan2(focus[0], focus[2]), yaw);
				wantPitch = nearest(PITCH, pitch);
			} else if (!held && idle > 2 && wantZoom < 1.2 && !calm) wantYaw += dt * 0.06;
			const tipped = Math.abs(wantPitch - nearest(PITCH, wantPitch)) > 1.1;
			if (tipped && idle > BACK_AFTER) wantPitch = nearest(PITCH, wantPitch);
			const speed = held ? 16 : 3;
			yaw = ease(yaw, wantYaw, dt, speed);
			pitch = ease(pitch, wantPitch, dt, speed);
			zoom = ease(zoom, focus ? Math.max(2, wantZoom) : wantZoom, dt, focus ? 3 : 7);
			const goal = aim();
			at = [0, 1, 2].map((i) => ease(at[i], goal[i], dt, focus ? 3 : 7)) as unknown as Vec3;
		},
		/** Narrow screens fit the width; the globe sits above the panel at the bottom. */
		view(width: number, height: number, wobble: Vec3): View {
			const aspect = width / height;
			const dist = Math.max(5.3 / (TAN * aspect), 7.4 / TAN) / zoom;
			const lift = (aspect < 0.8 ? 0.13 : 0.17) * dist * TAN * (0.65 + 0.35 * Math.cos(tilt()));
			const p = [Math.sin(pitch), Math.cos(pitch)];
			const up: Vec3 = [-Math.sin(yaw) * p[0], p[1], -Math.cos(yaw) * p[0]];
			const center = [0, 1, 2].map((i) => at[i] - up[i] * lift + wobble[i]) as unknown as Vec3;
			return viewFrom(center, yaw, pitch, dist, aspect);
		},
		focus(to: Vec3 | null) {
			focus = to;
			if (!to) wantYaw = yaw;
		},
		turn(dx: number, dy: number, width: number) {
			held = true;
			focus = null;
			const step = 4 / Math.max(320, Math.min(width, 900)) / Math.sqrt(wantZoom);
			// on its head, left and right would feel swapped
			wantYaw -= dx * step * (Math.cos(pitch) < 0 ? -1 : 1);
			wantPitch += dy * step;
		},
		release() {
			held = false;
			idle = 0;
		},
		zoomBy(factor: number) {
			focus = null;
			idle = 0;
			wantZoom = clamp(wantZoom * factor, 0.75, MAX_ZOOM);
		},
	};
}
