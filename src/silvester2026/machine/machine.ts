// The chain reaction itself: bodies, what starts what, and what happened when. Runs the same in
// the browser and in the tests (Babylon's NullEngine).
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js';
import { DistanceConstraint } from '@babylonjs/core/Physics/v2/physicsConstraint.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { createBodies, v, type Bodies, type Part } from './bodies.ts';
import * as c from './course.ts';
import { add, spotAt, toPath, trough, type Path, type Surface, type Vec } from './path.ts';
import * as r from './ride.ts';

/** What happens, in this order */
export const STEPS = [
	'ready',
	'pop',
	'dominoes',
	'chimes',
	'cannon',
	'flight',
	'funnel',
	'ride',
	'jump',
	'strike',
	'fuse',
	'swing',
	'crash',
] as const;
export type Step = (typeof STEPS)[number];

/** The chain must not stop because of one unlucky bounce: seconds until the next step is helped */
const PATIENCE: Partial<Record<Step, number>> = {
	pop: 16,
	dominoes: 9,
	chimes: 16,
	funnel: 16,
	ride: 14,
	jump: 5,
	swing: 5,
};
const GRAVITY = 14;
const STEP = 1 / 120;
const AIMING = 2.2;
/** The marble enters the funnel at this pace, whatever the shot was like */
const CIRCLING = 8;

const heading = (ahead: Vec) =>
	Quaternion.RotationYawPitchRoll(Math.atan2(ahead[0], ahead[2]), 0, 0);

/** Speed that carries a ball from one place to another in the given time */
export const shot = (from: Vector3, to: Vector3, seconds: number) =>
	to
		.subtract(from)
		.scale(1 / seconds)
		.add(new Vector3(0, (GRAVITY * seconds) / 2, 0));

function funnelSurface(): Surface {
	const around = 72;
	const rows = r.funnelShape;
	const positions = rows.flatMap(([radius, height]) =>
		Array.from({ length: around + 1 }, (_, i) => {
			const a = (i / around) * Math.PI * 2;
			return [Math.cos(a) * radius, height, Math.sin(a) * radius];
		}).flat(),
	);
	const indices = rows.slice(1).flatMap((_, j) =>
		Array.from({ length: around }, (__, i) => {
			const a = j * (around + 1) + i;
			const b = a + around + 1;
			return [a, b, a + 1, a + 1, b, b + 1];
		}).flat(),
	);
	return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

function tracks({ surface, still }: Bodies) {
	const open = { radius: 0.8, left: 100, right: 100 };
	surface('spiral', trough(c.spiralPath, open));
	surface('chimes', trough(c.chimePath, { radius: 0.8, left: 95, right: 95 }));
	const piece = (from: number, to: number): Path =>
		toPath(r.ridePath.points.slice(from, to), r.ridePath.ups?.slice(from, to));
	surface('ride-in', trough(piece(0, r.RIDE_OPEN + 1), open));
	// all around: nothing gets lost in the looping
	const hold = { radius: 0.66, left: 178, right: 178 };
	surface('ride', trough(piece(r.RIDE_OPEN, r.ridePath.points.length), hold));
	surface('funnel', funnelSurface(), r.FUNNEL.at);
	still('table', c.TABLE.at, c.TABLE.size);
	still('floor', [40, -0.5, 0], [420, 1, 420]);
}

function cast({ ball, part, box, upright }: Bodies) {
	const top = spotAt(c.spiralPath, 0.8).at;
	const D = c.DOMINO;
	const cube = [c.BLOCK * 0.98, c.BLOCK, c.BLOCK * 0.98] as const;
	return {
		marble: ball('marble', [top[0], top[1] + c.MARBLE, top[2]], c.MARBLE, 3),
		runner: ball(
			'runner',
			[c.chimeStart[0], c.chimeStart[1] + c.MARBLE, c.chimeStart[2]],
			c.MARBLE,
			3,
		),
		stones: c.dominoes.map(({ at, ahead }, i) =>
			part({
				name: `domino${i}`,
				at: new Vector3(at[0], c.TABLE_Y + D.height / 2, at[2]),
				turn: heading(ahead),
				shape: box([D.width, D.height, D.thick]),
				mass: 2,
				look: { friction: 0.08, restitution: 0 },
			}),
		),
		pins: r.pins.map((at, i) => upright(`pin${i}`, at, r.PIN.radius, r.PIN.height, r.PIN.mass)),
		blocks: c.blocksOf('2026').map((at, i) =>
			part({
				name: `block${i}`,
				at: v(at),
				shape: box(cube),
				mass: 0.5,
				look: { friction: 0.6, restitution: 0.15 },
			}),
		),
		disco: ball('disco', c.discoStart, c.DISCO.radius, c.DISCO.mass),
	};
}

export type Machine = ReturnType<typeof createMachine>;

export function createMachine(scene: Scene, onStep: (step: Step) => void) {
	const bodies = createBodies(scene);
	tracks(bodies);
	const { marble, runner, stones, pins, blocks, disco } = cast(bodies);
	disco.body.setMotionType(PhysicsMotionType.STATIC);
	const hook = new TransformNode('hook', scene);
	hook.position = v(c.pivot);
	const anchor = new PhysicsBody(hook, PhysicsMotionType.STATIC, true, scene);

	const engine = scene.getPhysicsEngine()!;
	let step: Step = 'ready';
	let since = 0;
	let rest = 0;
	const enter = (next: Step) => {
		step = next;
		since = 0;
		onStep(next);
	};
	const push = (what: Part, dir: Vec, impulse: number) =>
		what.body.applyImpulse(v(dir).scale(impulse), what.node.position);
	const near = (what: Part, to: Vec) => Vector3.Distance(what.node.position, v(to));
	/** Puts a ball somewhere, at rest or on its way */
	function place(what: Part, at: Vec, speed?: Vector3) {
		what.body.setMotionType(speed ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.STATIC);
		what.body.disablePreStep = false;
		what.node.position = v(at);
		if (!speed) return;
		what.body.setLinearVelocity(speed);
		what.body.setAngularVelocity(Vector3.Zero());
	}
	const lean = (stone: Part) =>
		new Vector3(0, 1, 0).applyRotationQuaternion(stone.node.rotationQuaternion!).y;
	const late = () => since > (PATIENCE[step] ?? Infinity);

	function release() {
		disco.body.setMotionType(PhysicsMotionType.DYNAMIC);
		anchor.addConstraint(disco.body, new DistanceConstraint(c.DISCO.rope, scene));
		enter('swing');
	}

	/** The ball breaks the middle; a push from there takes the outer digits down as well */
	function crash() {
		for (const { node, body } of blocks) {
			const away = node.position.subtract(v([c.yearAt[0], 2, c.yearAt[2] + 4]));
			const strength = 34 / (3 + away.length());
			body.applyImpulse(away.normalize().scale(strength), node.position);
		}
		enter('crash');
	}

	/** Around the funnel, along its wall */
	function circle() {
		const out = runner.node.position.subtract(v(r.FUNNEL.at));
		const speed = new Vector3(out.z, 0, -out.x).normalize().scale(CIRCLING);
		const now = runner.body.getLinearVelocity();
		runner.body.setLinearVelocity(Vector3.Dot(speed, now) < 0 ? speed.scale(-1) : speed);
		runner.body.setLinearDamping(0.34);
	}

	const start = spotAt(r.ridePath, 1);
	const follow: Partial<Record<Step, () => void>> = {
		pop() {
			if (lean(stones[0]) < 0.97) enter('dominoes');
			else if (late()) push(stones[0], c.dominoes[0].ahead, 6);
		},
		dominoes() {
			if (Vector3.Distance(runner.node.position, runner.home.at) > 0.6) enter('chimes');
			else if (late()) push(runner, spotAt(c.chimePath, 1).ahead, 6);
		},
		chimes() {
			if (near(runner, c.chimeEnd) > 1.6 && !late()) return;
			place(runner, r.cannonAt);
			enter('cannon');
		},
		cannon() {
			if (since < AIMING) return;
			place(runner, r.cannonAt, shot(v(r.cannonAt), v(r.landing), r.FLIGHT));
			enter('flight');
		},
		flight() {
			if (since < r.FLIGHT - 0.05) return;
			circle();
			enter('funnel');
		},
		funnel() {
			if (runner.node.position.y > r.FUNNEL.at[1] - 0.6 && !late()) return;
			// a drum under the hole hides the hand that sets it on the track
			runner.body.setLinearDamping(0);
			place(runner, add(start.at, [0, c.MARBLE + 0.05, 0]), v(start.ahead).scale(4));
			enter('ride');
		},
		ride() {
			if (near(runner, r.jump) > 1.2 && !late()) return;
			// heavy enough to clear the bottles away
			runner.body.setMassProperties({ ...runner.body.getMassProperties(), mass: 9 });
			place(runner, add(r.jump, [-0.8, 0.8, 0]), v(r.TURBO));
			enter('jump');
		},
		jump() {
			if (pins.some((pin) => lean(pin) < 0.9)) enter('strike');
			else if (late()) push(pins[0], [-1, 0, 0], 12);
		},
		strike() {
			if (since > 2.6) enter('fuse');
		},
		fuse() {
			if (since > r.COUNTDOWN) release();
		},
		swing() {
			if (disco.node.position.z < c.yearAt[2] + 3.4 || late()) crash();
		},
	};

	/** Moves the world on by `seconds`, always in the same small steps */
	function update(seconds: number) {
		rest = Math.min(rest + seconds, 0.1);
		while (rest >= STEP) {
			rest -= STEP;
			since += STEP;
			engine._step(STEP);
			follow[step]?.();
		}
	}

	/** Pulls the ball up and out of the picture */
	function hoist(seconds: number) {
		const { node, body } = disco;
		if (node.position.y > c.pivot[1] + 14) return;
		if (body.getMotionType() === PhysicsMotionType.DYNAMIC) {
			body.setMotionType(PhysicsMotionType.STATIC);
			body.disablePreStep = false;
		}
		node.position.y += seconds * 8;
	}

	return {
		marble,
		runner,
		stones,
		pins,
		blocks,
		disco,
		bodies,
		place,
		pop() {
			if (step !== 'ready') return;
			push(marble, spotAt(c.spiralPath, 0.8).ahead, 9);
			enter('pop');
		},
		lean,
		hoist,
		update,
		get step() {
			return step;
		},
		/** Seconds since this step began */
		get since() {
			return since;
		},
	};
}
