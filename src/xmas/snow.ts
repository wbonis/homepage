// Snow inside the globe. A calm globe lets a few flakes fall while the rest lies on the ground;
// shaking lifts everything and stirs it around. Turned over, it falls into the dome. Buffers are updated in place (hot loop).
import { GLOBE_R, groundAt } from './layout.ts';
import type { Vec3 } from '../greetings/mat.ts';

export interface Snow {
	readonly count: number;
	/** x, y, z per flake */
	readonly positions: Float32Array;
	/** `down`: unit vector of gravity as seen from inside the globe */
	step(dt: number, energy: number, down?: Vec3): void;
}

const LIMIT = GLOBE_R - 0.12;
const rnd = (spread: number) => (Math.random() - 0.5) * 2 * spread;

const UPRIGHT: Vec3 = [0, -1, 0];

export function createSnow(count: number): Snow {
	const p = new Float32Array(count * 3);
	const v = new Float32Array(count * 3);
	const resting = new Uint8Array(count);
	let time = 0;

	function drop(i: number, top: boolean) {
		const angle = Math.random() * Math.PI * 2;
		const r = Math.sqrt(Math.random()) * (top ? 3.4 : 4.4);
		const x = Math.sin(angle) * r;
		const z = Math.cos(angle) * r;
		const roof = Math.sqrt(LIMIT * LIMIT - r * r) - 0.1;
		const floor = groundAt(x, z);
		p.set([x, top ? roof : floor + Math.random() * (roof - floor), z], i * 3);
		v.set([0, 0, 0], i * 3);
		resting[i] = 0;
	}
	for (let i = 0; i < count; i++) drop(i, false);

	function wake(i: number, dt: number, energy: number, down: Vec3) {
		// tipped over: the ground lets go of its snow, a bit at a time
		if (down[1] > -0.5) {
			if (Math.random() < dt * 4) resting[i] = 0;
			return;
		}
		if (energy > 0.08 && Math.random() < energy * dt * 14) {
			resting[i] = 0;
			v.set([rnd(3), 3 + Math.random() * 11 * energy, rnd(3)], i * 3);
		} else if (Math.random() < dt * 0.07) drop(i, true);
	}

	function move(i: number, dt: number, energy: number, down: Vec3) {
		const k = i * 3;
		const [x, y, z] = [p[k], p[k + 1], p[k + 2]];
		const sway = Math.sin(time * 1.3 + i * 1.7) * 0.25;
		const swirl = energy * 5;
		const drag = Math.min(1, dt * 1.8);
		// a globe that is being turned lets its snow fall faster than a calm one
		const fall = (0.55 + (i % 5) * 0.08) * (down[1] < -0.9 ? 1 : 3.2);
		v[k] += (z * swirl * 0.35 + sway + down[0] * fall - v[k]) * drag + rnd(energy * 34) * dt;
		v[k + 1] += (down[1] * fall - v[k + 1]) * drag + rnd(energy * 60) * dt + energy * 1.1 * dt;
		v[k + 2] +=
			(-x * swirl * 0.35 + sway * 0.6 + down[2] * fall - v[k + 2]) * drag + rnd(energy * 34) * dt;
		p[k] = x + v[k] * dt;
		p[k + 1] = y + v[k + 1] * dt;
		p[k + 2] = z + v[k + 2] * dt;
	}

	/** Back inside the glass; landing on the ground means resting there. */
	function contain(i: number, down: Vec3) {
		const k = i * 3;
		const r = Math.hypot(p[k], p[k + 1], p[k + 2]);
		if (r > LIMIT) {
			for (let a = 0; a < 3; a++) {
				p[k + a] *= LIMIT / r;
				v[k + a] *= -0.3;
			}
		}
		const floor = groundAt(p[k], p[k + 2]);
		if (p[k + 1] > floor) return;
		// near the glass the ground is wider than the sphere allows: pull the flake inward
		const max = Math.sqrt(Math.max(0, LIMIT * LIMIT - floor * floor)) - 0.1;
		const flat = Math.hypot(p[k], p[k + 2]);
		if (flat > max) {
			p[k] *= max / flat;
			p[k + 2] *= max / flat;
		}
		p[k + 1] = groundAt(p[k], p[k + 2]) + 0.02;
		if (down[1] < -0.5) resting[i] = 1;
	}

	return {
		count,
		positions: p,
		step(dt, energy, down = UPRIGHT) {
			time += dt;
			for (let i = 0; i < count; i++) {
				if (resting[i]) wake(i, dt, energy, down);
				else {
					move(i, dt, energy, down);
					contain(i, down);
				}
			}
		},
	};
}
