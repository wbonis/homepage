// What is to be seen and heard at every step, besides the physics.
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { v } from '../machine/bodies.ts';
import type { Machine, Step } from '../machine/machine.ts';
import { chimes, passed } from '../machine/notes.ts';
import { COUNTDOWN, hoop, jump, pins } from '../machine/ride.ts';
import type { Props } from '../stage/props.ts';
import type { Lights } from '../stage/stage.ts';
import type { Operator } from './camera.ts';
import type { Sound } from './sound.ts';
import type { Sparks } from './sparks.ts';

interface Crew {
	machine: Machine;
	props: Props;
	sound: Sound;
	sparks: Sparks;
	lights: Lights;
	operator: Operator;
	/** Visitors who asked for less motion get no shaking */
	calm: boolean;
	countdown: HTMLElement;
}

const GOLD = [1, 0.72, 0.3] as const;
const FIRE = [1, 0.36, 0.08] as const;
const WHITE = [1, 0.95, 0.85] as const;

export function createActs(crew: Crew) {
	const { machine, props, sound, sparks, lights, operator, calm, countdown } = crew;
	const fallen = new Set<number>();
	const gateLight = chimes.map(() => 0);
	let struck = 0;
	let beat = 0;
	let left = 0;
	const bump = (strength: number) => !calm && operator.bump(strength);
	const boom = (
		at: Vector3,
		reach: number,
		colors: readonly (typeof GOLD | typeof WHITE | typeof FIRE)[],
	) =>
		colors.forEach((color, i) =>
			sparks.burst({ at, kind: 'peony', color, reach: reach * (1 - i * 0.3), life: 1.5 }),
		);

	const enter: Partial<Record<Step, () => void>> = {
		pop() {
			sound.pop();
			sound.load();
			bump(0.7);
			for (const color of [GOLD, WHITE])
				sparks.burst({ at: new Vector3(0, 18.6, 0), kind: 'palm', color, reach: 13, life: 1.6 });
		},
		cannon: () => sound.ratchet(),
		flight() {
			sound.cannon();
			bump(2);
			boom(props.wild.gun.muzzle, 15, [FIRE, GOLD, WHITE]);
			lights.flash(new Color3(1, 0.6, 0.25), 60000);
		},
		funnel: () => boom(machine.runner.node.position.clone(), 6, [WHITE]),
		jump() {
			sound.turbo();
			sparks.burst({ at: v(jump), kind: 'palm', color: [0.2, 0.9, 1], reach: 10, life: 1 });
		},
		strike() {
			sound.strike();
			bump(1.6);
			boom(v(pins[4]), 10, [GOLD]);
		},
		fuse() {
			left = COUNTDOWN + 1;
			props.showLane(false); // in the way of the fuse
		},
		swing() {
			countdown.textContent = '';
			sound.swing();
		},
		crash() {
			sound.crash();
			sound.orchestra();
			bump(2.2);
		},
	};

	function cork(dt: number) {
		if (machine.step === 'ready' || !props.cork.isEnabled()) return;
		props.cork.position.addInPlace(new Vector3(-5, 34, 6).scale(dt));
		props.cork.rotation.x += dt * 9;
		props.cork.rotation.z += dt * 5;
		if (props.cork.position.y > 120) props.cork.setEnabled(false);
	}

	function rolling() {
		const { step } = machine;
		if (step === 'pop') return machine.marble;
		return ['chimes', 'funnel', 'ride'].includes(step) ? machine.runner : undefined;
	}

	function dominoes() {
		if (machine.step !== 'dominoes' && machine.step !== 'chimes') return;
		machine.stones.forEach((stone, i) => {
			if (fallen.has(i) || machine.lean(stone) > 0.9) return;
			fallen.add(i);
			sound.click(i);
		});
	}

	function gates(dt: number) {
		if (machine.step === 'chimes')
			while (struck < chimes.length && passed(machine.runner.node.position, struck)) {
				sound.chime(chimes[struck].freq);
				gateLight[struck++] = 5;
			}
		gateLight.forEach((power, i) => {
			if (!power) return;
			gateLight[i] = Math.max(0.9, power - dt * 5);
			props.light(i, gateLight[i]);
		});
	}

	/** Flames, sparks and tails that need a new puff every moment */
	function puffs(dt: number) {
		beat += dt;
		if (beat < 0.09) return;
		beat = 0;
		const { step } = machine;
		if (step === 'ride' || step === 'jump') {
			const a = Math.random() * Math.PI * 2;
			const at = v(hoop).add(new Vector3(0, Math.sin(a) * 2.7, Math.cos(a) * 2.7));
			sparks.burst({ at, kind: 'peony', color: FIRE, reach: 3.2, life: 0.7 });
		}
		if (step === 'flight' || step === 'jump')
			sparks.burst({
				at: machine.runner.node.position.clone(),
				kind: 'peony',
				color: GOLD,
				reach: 2,
				life: 0.7,
			});
		if (step === 'fuse') {
			const at = props.wild.burn(machine.since / COUNTDOWN);
			sparks.burst({ at, kind: 'peony', color: WHITE, reach: 4.5, life: 0.5 });
		}
	}

	function count() {
		if (machine.step !== 'fuse') return;
		const now = Math.max(1, Math.ceil(COUNTDOWN - machine.since));
		if (now === left) return;
		left = now;
		countdown.textContent = String(now);
		// starts the animation of the number again
		countdown.getAnimations().forEach((a) => {
			a.currentTime = 0;
			a.play();
		});
		sound.count(now);
	}

	function cannon() {
		const { step, since } = machine;
		if (step === 'cannon') props.wild.gun.turn(Math.min(1, since / 1.7), 0);
		if (step === 'flight') props.wild.gun.turn(1, Math.max(0, 1 - since) * 1.6);
	}

	return {
		enter: (step: Step) => enter[step]?.(),
		update(dt: number) {
			cork(dt);
			sound.roll(rolling()?.body.getLinearVelocity().length() ?? 0);
			dominoes();
			gates(dt);
			puffs(dt);
			cannon();
			count();
		},
	};
}

/** Slow motion: through the burning hoop, and while the old year breaks */
export function pace(machine: Machine): number {
	const { step, since, runner } = machine;
	if (step === 'jump') return Math.abs(runner.node.position.x - hoop[0]) < 3.4 ? 0.25 : 1;
	if (step === 'strike') return since < 0.35 ? 0.3 : 1;
	if (step === 'crash') return since < 0.25 ? 0.22 : Math.min(1, 0.22 + (since - 0.25) * 0.9);
	return 1;
}
