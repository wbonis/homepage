// The camera operator: one shot per step, soft hands, and the visitor may lean in any direction.
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';
import * as c from '../machine/course.ts';
import type { Machine, Step } from '../machine/machine.ts';
import { rideShots } from './ride-shots.ts';

export interface Shot {
	eye: Vector3;
	target: Vector3;
	/** How fast eye and target follow, per second */
	hands: number;
	/** Another name than before: a hard cut instead of a move */
	cut?: string;
}

const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function createCamera(scene: Scene, machine: Machine, canvas: HTMLCanvasElement) {
	const camera = new FreeCamera('camera', at(-13, 13, 30), scene);
	camera.minZ = 0.3;
	camera.maxZ = 1800;
	camera.fov = 0.85;
	const target = at(4, 9, 0);
	const lean = { yaw: 0, pitch: 0, zoom: 1 };
	let shake = 0;
	let time = 0;

	/** The wave of falling dominoes: the foremost one that leans */
	function wave() {
		let front = 0;
		machine.stones.forEach((s, i) => {
			const up = 1 - 2 * (s.node.rotationQuaternion!.x ** 2 + s.node.rotationQuaternion!.z ** 2);
			if (up < 0.985) front = i;
		});
		return front;
	}

	const shots: Partial<Record<Step | 'free', (narrow: number, time: number) => Shot>> = {
		...rideShots(machine),
		ready: (n) => ({
			eye: at(-8 + Math.sin(time * 0.12) * 5, 15 + 3 * n, 20 + 11 * n),
			target: at(3 - 2.4 * n, 11.5, 0),
			hands: 1.2,
		}),
		pop: (n) => {
			const p = machine.marble.node.position;
			const angle = Math.atan2(p.z, p.x) + 0.55;
			const far = 14 + 5 * n;
			return {
				eye: at(Math.cos(angle) * far, p.y + 3.4, Math.sin(angle) * far),
				target: at(p.x * 0.72, p.y - 0.6, p.z * 0.72),
				hands: 2.6,
			};
		},
		dominoes: (n) => {
			const i = Math.min(c.dominoes.length - 1, wave() + 2);
			const { at: p, ahead } = c.dominoes[i];
			const [side, on] = [5.6 + 2 * n, 7.5 + 4 * n];
			return {
				eye: at(
					p[0] + ahead[0] * on - ahead[2] * side,
					p[1] + 4.4 + n,
					p[2] + ahead[2] * on + ahead[0] * side,
				),
				target: at(p[0], p[1] + 1.1, p[2]),
				hands: 2.4,
			};
		},
		chimes: (n) => {
			const p = machine.runner.node.position;
			const speed = machine.runner.body.getLinearVelocity();
			const dir = speed.length() > 0.8 ? speed.normalize() : at(1, 0, 0);
			return {
				eye: at(p.x - dir.x * (7 + 3 * n), p.y + 3.6 + n, p.z - dir.z * (7 + 3 * n)),
				target: at(p.x + dir.x * 5, p.y + 0.7, p.z + dir.z * 5),
				hands: 2.8,
			};
		},
		swing: (n) => ({
			eye: at(c.yearAt[0] + 15 - 6 * n, 5.5, c.yearAt[2] + 27 + 12 * n),
			target: at(c.yearAt[0] - 1, 6.5, c.yearAt[2] + 3),
			hands: 3,
		}),
		crash: (n) => {
			const t = Math.min(1, time / 6);
			const e = t * t * (3 - 2 * t);
			return {
				eye: at(
					c.yearAt[0] + (15 - 6 * n) * (1 - e) + Math.sin(time * 0.07) * 9 * e,
					5.5 + (1.5 + 4 * n) * e,
					c.yearAt[2] + 27 + (8 + 40 * n) * e,
				),
				target: at(c.yearAt[0], 6.5 + 11 * e, c.yearAt[2] - 12 * e),
				hands: 2.2,
			};
		},
		free: (n) => {
			const t = time * 0.045;
			return {
				eye: at(c.yearAt[0] + Math.sin(t) * 16, 8 + 4 * n, c.yearAt[2] + 35 + 40 * n),
				target: at(c.yearAt[0], 12, c.yearAt[2] - 12),
				hands: 1.5,
			};
		},
	};

	let shot: Step | 'free' = 'ready';
	let lastCut: string | undefined;
	const eye = camera.position.clone();

	return {
		camera,
		target,
		cut(next: Step | 'free') {
			shot = next;
			time = 0;
		},
		bump: (strength: number) => (shake = Math.max(shake, strength)),
		drag(dx: number, dy: number) {
			lean.yaw = Math.max(-1.2, Math.min(1.2, lean.yaw - dx * 0.005));
			lean.pitch = Math.max(-0.35, Math.min(0.7, lean.pitch + dy * 0.004));
		},
		zoom: (factor: number) => (lean.zoom = Math.max(0.6, Math.min(1.6, lean.zoom * factor))),
		update(dt: number, holding: boolean) {
			time += dt;
			const narrow = Math.max(0, Math.min(1, 1.35 - canvas.clientWidth / canvas.clientHeight));
			const want = shots[shot]!(narrow, time);
			const cutTo = want.cut !== undefined && want.cut !== lastCut;
			lastCut = want.cut;
			const k = cutTo ? 1 : 1 - Math.exp(-want.hands * dt);
			Vector3.LerpToRef(eye, want.eye, k, eye);
			Vector3.LerpToRef(target, want.target, k * 1.15 > 1 ? 1 : k * 1.15, target);
			if (!holding) {
				const back = Math.exp(-dt * 0.5);
				lean.yaw *= back;
				lean.pitch *= back;
			}
			const arm = eye.subtract(target).scale(lean.zoom);
			const flat = Math.hypot(arm.x, arm.z);
			const yaw = Math.atan2(arm.z, arm.x) + lean.yaw;
			const pitch = Math.max(-0.1, Math.min(1.4, Math.atan2(arm.y, flat) + lean.pitch));
			const far = arm.length();
			shake *= Math.exp(-dt * 3.2);
			const jolt = () => (Math.random() - 0.5) * shake;
			camera.position.set(
				target.x + Math.cos(yaw) * Math.cos(pitch) * far + jolt(),
				Math.max(0.7, target.y + Math.sin(pitch) * far + jolt()),
				target.z + Math.sin(yaw) * Math.cos(pitch) * far,
			);
			camera.setTarget(target);
		},
	};
}
export type Operator = ReturnType<typeof createCamera>;
