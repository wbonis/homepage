// Steering: the mouse position, a finger that is dragged from where it touched, or keys.
import type { Input } from './flight.ts';

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
	ArrowLeft: [-1, 0],
	KeyA: [-1, 0],
	ArrowRight: [1, 0],
	KeyD: [1, 0],
	ArrowUp: [0, 1],
	KeyW: [0, 1],
	ArrowDown: [0, -1],
	KeyS: [0, -1],
};
/** dragging a finger this far is full rudder */
const REACH = 90;
const clamp = (v: number) => Math.min(1, Math.max(-1, v));
/** a quiet middle, then softly more */
const soften = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.08) ** 1.35 * 1.1;

export interface Actions {
	rocket: () => void;
	land: () => void;
}

export function createControls(boostButton: HTMLElement, actions: Actions) {
	const down = new Set<string>();
	let stick: readonly [number, number] = [0, 0];
	let finger: { id: number; x: number; y: number } | null = null;
	let pressed = false;
	let undo: AbortController | null = null;

	function key(e: KeyboardEvent) {
		if (e.code === 'Escape') return actions.land();
		if (e.code === 'KeyF' && !e.repeat) return actions.rocket();
		// the keys of a focused button belong to that button
		const typed =
			e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter');
		if (typed || !(e.code in KEYS || e.code === 'Space' || e.code.startsWith('Shift'))) return;
		e.preventDefault();
		if (e.type === 'keydown') down.add(e.code);
		else down.delete(e.code);
	}
	function move(e: PointerEvent) {
		if (e.pointerType === 'mouse') {
			const half = Math.min(innerWidth, innerHeight * 1.4) / 2;
			stick = [
				(e.clientX - innerWidth / 2) / half,
				(innerHeight / 2 - e.clientY) / (innerHeight / 2),
			];
		} else if (finger?.id === e.pointerId)
			stick = [(e.clientX - finger.x) / REACH, (finger.y - e.clientY) / REACH];
	}
	function touch(e: PointerEvent) {
		if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return;
		finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
	}
	function release(e: PointerEvent) {
		if (finger?.id !== e.pointerId) return;
		finger = null;
		stick = [0, 0];
	}

	return {
		start() {
			undo = new AbortController();
			const { signal } = undo;
			addEventListener('keydown', key, { signal });
			addEventListener(
				'keyup',
				(e) => {
					down.delete(e.code);
				},
				{ signal },
			);
			addEventListener('pointermove', move, { signal });
			addEventListener('pointerdown', touch, { signal });
			for (const type of ['pointerup', 'pointercancel'] as const)
				addEventListener(type, release, { signal });
			boostButton.addEventListener('pointerdown', () => (pressed = true), { signal });
			for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const)
				boostButton.addEventListener(type, () => (pressed = false), { signal });
			addEventListener('blur', () => down.clear(), { signal });
		},
		stop() {
			undo?.abort();
			down.clear();
			[stick, finger, pressed] = [[0, 0], null, false];
		},
		read(): Input {
			const held = [...down].map((code) => KEYS[code] ?? [0, 0]);
			const keys = held.reduce<[number, number]>((s, k) => [s[0] + k[0], s[1] + k[1]], [0, 0]);
			const byKey = keys[0] !== 0 || keys[1] !== 0;
			const [x, y] = byKey ? keys : stick.map((v) => soften(clamp(v)));
			const boost = pressed || down.has('Space') || down.has('ShiftLeft') || down.has('ShiftRight');
			return { x: clamp(x), y: clamp(y), boost };
		},
	};
}
