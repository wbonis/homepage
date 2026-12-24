// What the visitor may do afterwards: throw balls, and knock down the new year as well.
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import type { Part } from './bodies.ts';
import type { Machine } from './machine.ts';
import type { Vec } from './path.ts';

export const THROWN = 0.6;
const POOL = 18;
const SPEED = 46;
/** Steeper than this, and the ball is a rocket */
const SKYWARDS = 0.3;
const FUSE = 1.15;
const AWAY: Vec = [0, -60, 0];

export function createPlay({ bodies, place }: Machine, onHit: (strength: number) => void) {
	const balls = Array.from({ length: POOL }, (_, i) => {
		const ball = bodies.ball(`thrown${i}`, AWAY, THROWN, 5);
		ball.body.setMotionType(PhysicsMotionType.STATIC);
		ball.body.setCollisionCallbackEnabled(true);
		ball.body.getCollisionObservable().add((hit) => onHit(hit.impulse));
		return ball;
	});
	let next = 0;
	let rockets: { ball: Part; left: number }[] = [];
	return {
		balls,
		throwBall(from: Vector3, dir: Vector3) {
			const ball = balls[next];
			next = (next + 1) % POOL;
			const at = from.add(dir.scale(1.6));
			place(ball, [at.x, at.y, at.z], dir.scale(SPEED));
			rockets = rockets.filter((r) => r.ball !== ball);
			if (dir.y > SKYWARDS) rockets = [...rockets, { ball, left: FUSE }];
		},
		/** Rockets whose time is up; they are gone afterwards */
		update(dt: number): Vector3[] {
			rockets = rockets.map((r) => ({ ...r, left: r.left - dt }));
			const due = rockets.filter((r) => r.left <= 0);
			rockets = rockets.filter((r) => r.left > 0);
			return due.map(({ ball }) => {
				const at = ball.node.position.clone();
				place(ball, AWAY);
				return at;
			});
		},
		/** Loose blocks that stay in the air until something touches them */
		stack: (places: readonly Vector3[], size: number): Part[] =>
			places.map((at, i) =>
				bodies.part({
					name: `new${i}`,
					at,
					shape: bodies.box([size, size, size]),
					mass: 1.2,
					look: { friction: 0.6, restitution: 0.2 },
				}),
			),
	};
}
export type Play = ReturnType<typeof createPlay>;
