// After the show the visitor has the camera: look around, fly, throw.
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';

const PACE = 17;
const FAST = 2.6;
const RANGE = 165;
const MIDDLE = new Vector3(55, 0, -10);

const KEYS: Record<string, readonly [number, number, number]> = {
	KeyW: [0, 0, 1],
	ArrowUp: [0, 0, 1],
	KeyS: [0, 0, -1],
	ArrowDown: [0, 0, -1],
	KeyA: [-1, 0, 0],
	ArrowLeft: [-1, 0, 0],
	KeyD: [1, 0, 0],
	ArrowRight: [1, 0, 0],
	KeyE: [0, 1, 0],
	KeyQ: [0, -1, 0],
};

export const isMoveKey = (code: string) => code in KEYS;

/** The thumb stick for touch: gives -1 to 1 to the right and ahead */
function createStick(base: HTMLElement) {
	const knob = base.firstElementChild as HTMLElement;
	let push = { x: 0, y: 0 };
	const show = () => (knob.style.transform = `translate(${push.x * 36}px, ${-push.y * 36}px)`);
	const move = (e: PointerEvent) => {
		const box = base.getBoundingClientRect();
		const x = (e.clientX - box.left - box.width / 2) / (box.width / 2);
		const y = (box.top + box.height / 2 - e.clientY) / (box.height / 2);
		const l = Math.max(1, Math.hypot(x, y));
		push = { x: x / l, y: y / l };
		show();
	};
	const end = () => {
		push = { x: 0, y: 0 };
		show();
	};
	base.addEventListener('pointerdown', (e) => {
		base.setPointerCapture(e.pointerId);
		move(e);
	});
	base.addEventListener('pointermove', (e) => base.hasPointerCapture(e.pointerId) && move(e));
	base.addEventListener('pointerup', end);
	base.addEventListener('pointercancel', end);
	return () => push;
}

export function createRoam(camera: FreeCamera, stickBase: HTMLElement) {
	const held = new Set<string>();
	const stick = createStick(stickBase);
	const speed = Vector3.Zero();
	let yaw = 0;
	let pitch = 0;
	let on = false;
	addEventListener('keydown', (e) => held.add(e.code));
	addEventListener('keyup', (e) => held.delete(e.code));
	addEventListener('blur', () => held.clear());

	const ahead = () =>
		new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

	return {
		get on() {
			return on;
		},
		ahead,
		begin() {
			const dir = camera.getForwardRay().direction;
			yaw = Math.atan2(dir.x, dir.z);
			pitch = Math.asin(dir.y);
			on = true;
		},
		/** The world follows the pointer, as if it were pulled along */
		look(dx: number, dy: number) {
			yaw -= dx * 0.0042;
			pitch = Math.max(-1.35, Math.min(1.35, pitch + dy * 0.0042));
		},
		update(dt: number) {
			const thumb = stick();
			const want = [...held].reduce(
				(sum, key) => (KEYS[key] ? sum.add(new Vector3(...KEYS[key])) : sum),
				new Vector3(thumb.x, 0, thumb.y),
			);
			const pace = PACE * (held.has('ShiftLeft') || held.has('ShiftRight') ? FAST : 1);
			const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
			const goal = ahead()
				.scale(want.z)
				.add(right.scale(want.x))
				.add(new Vector3(0, want.y, 0));
			if (goal.length() > 1) goal.normalize();
			Vector3.LerpToRef(speed, goal.scale(pace), 1 - Math.exp(-dt * 5), speed);
			const at = camera.position.add(speed.scale(dt));
			const off = at.subtract(MIDDLE);
			const far = Math.hypot(off.x, off.z);
			if (far > RANGE)
				at.set(MIDDLE.x + (off.x / far) * RANGE, at.y, MIDDLE.z + (off.z / far) * RANGE);
			at.y = Math.max(0.9, Math.min(75, at.y));
			camera.position.copyFrom(at);
			camera.setTarget(at.add(ahead()));
		},
	};
}
