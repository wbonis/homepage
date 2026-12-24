// Where the camera stands during the wild part. Several cameras, cut like a sports broadcast.
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { v } from '../machine/bodies.ts';
import { yearAt } from '../machine/course.ts';
import type { Machine, Step } from '../machine/machine.ts';
import { spotAt, total } from '../machine/path.ts';
import * as r from '../machine/ride.ts';
import type { Shot } from './camera.ts';

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
type Shots = Partial<Record<Step, (narrow: number, time: number) => Shot>>;

export function rideShots(machine: Machine): Shots {
	const ball = () => machine.runner.node.position;
	const gun = v(r.cannonAt);
	const aim = v(r.landing).subtract(gun).normalize();
	const [fx, fy, fz] = r.FUNNEL.at;

	const chase = (back: number, up: number, hands: number, aside = 0): Shot => {
		const dir = machine.runner.body.getLinearVelocity().normalize();
		const flat = Math.hypot(dir.x, dir.z) || 1;
		const above = at((-dir.x * dir.y) / flat, flat, (-dir.z * dir.y) / flat);
		return {
			eye: ball()
				.subtract(dir.scale(back))
				.add(above.scale(up))
				.add(at(aside, 0, 0)),
			target: ball().add(dir.scale(5)),
			hands,
		};
	};

	return {
		cannon: (n) => ({
			eye: at(gun.x - 9 - 3 * n, 4.6 + n, gun.z - 1.5 + 5 * n),
			target: gun.add(aim.scale(7)).add(at(0, 1, 0)),
			hands: 3,
		}),
		flight: (n) => chase(8 + 3 * n, 2.4, 7),
		funnel: (n, time) => {
			const a = 2.4 + time * 0.16;
			const far = 11 + 6 * n;
			return {
				eye: at(fx + Math.cos(a) * far, fy + 13 + 3 * n, fz + Math.sin(a) * far),
				target: at(fx, fy + 2.4, fz),
				hands: 3,
			};
		},
		ride: (n) => {
			const p = ball();
			if (p.z > -1.5 && p.y > 6) return { ...chase(6 + 2 * n, 2, 9, 3.6), cut: 'drop' };
			if (p.z > -15.5 && p.x > 101.4)
				return {
					eye: at(r.ridePath.points[0][0] + 13 + 7 * n, 5.4, -1 + 3 * n),
					target: at(103, 6.2 * 0.6 + p.y * 0.4, -9 * 0.6 + p.z * 0.4),
					hands: 8,
					cut: 'loop',
				};
			return {
				eye: at(86, 7.5 + 2 * n, -9 + 6 * n),
				target: p.clone(),
				hands: 9,
				cut: 'turn',
			};
		},
		jump: (n) => {
			const p = ball();
			if (p.x > r.hoop[0] - 5)
				return {
					eye: at(r.hoop[0] - 9 - 3 * n, 4.2, r.hoop[2] + 9 + 4 * n),
					target: at(p.x * 0.5 + r.hoop[0] * 0.5, p.y * 0.5 + r.hoop[1] * 0.5, r.hoop[2]),
					hands: 7,
					cut: 'hoop',
				};
			return pinsShot(n);
		},
		strike: (n) => pinsShot(n),
		fuse: (n, time) => {
			const { at: p } = spotAt(r.fusePath, (total(r.fusePath) * time) / r.COUNTDOWN);
			return {
				eye: at(p[0] + 6 + 2 * n, p[1] + 3.4 + n, p[2] + 10 + 5 * n),
				target: at(p[0] * 0.75 + yearAt[0] * 0.25, p[1] + 1.6, p[2] - 1.5),
				hands: 3,
				cut: 'fuse',
			};
		},
	};

	function pinsShot(n: number): Shot {
		const [x, , z] = r.pins[0];
		return {
			eye: at(x + 1.5, 2.6 + n, z - 10.5 - 6 * n),
			target: at(x - 2, 1.9, z),
			hands: 3,
			cut: 'pins',
		};
	}
}
