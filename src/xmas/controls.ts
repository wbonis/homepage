// Mouse, fingers and keys on the globe: drag turns it in every direction (also upside down),
// wheel and pinch zoom, a wild drag shakes, a tap picks.

export interface ControlHandlers {
	turn(dx: number, dy: number): void;
	release(): void;
	/** factor, 1 = no change */
	zoom(factor: number): void;
	tap(x: number, y: number): void;
	wild(): void;
}

interface Finger {
	x: number;
	y: number;
	t: number;
}

const SLOP = 9;

export function wireControls(canvas: HTMLCanvasElement, on: ControlHandlers) {
	const fingers = new Map<number, Finger>();
	let start: { x: number; y: number } | null = null;
	let moved = false;
	let way = { x: 0, y: 0, turns: 0 };

	const spread = () => {
		const [a, b] = [...fingers.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	};

	/** Fast back and forth is shaking. */
	function feelShake(dx: number, dy: number, dt: number) {
		if (Math.hypot(dx, dy) < 2) return;
		const back = dx * way.x + dy * way.y < 0;
		way = { x: dx, y: dy, turns: way.turns + (back ? 1 : 0) };
		if (way.turns > 2 && Math.hypot(dx, dy) / Math.max(1, dt) > 0.7) on.wild();
	}

	canvas.addEventListener('pointerdown', (e) => {
		canvas.setPointerCapture(e.pointerId);
		fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
		if (fingers.size > 1) {
			moved = true;
			return;
		}
		start = { x: e.clientX, y: e.clientY };
		moved = false;
		way = { x: 0, y: 0, turns: 0 };
	});
	canvas.addEventListener('pointermove', (e) => {
		const last = fingers.get(e.pointerId);
		if (!last || !start) return;
		if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < SLOP) return;
		moved = true;
		const before = fingers.size === 2 ? spread() : 0;
		fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
		if (fingers.size === 2) return on.zoom(spread() / Math.max(1, before));
		const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
		on.turn(dx, dy);
		feelShake(dx, dy, e.timeStamp - last.t);
	});
	const end = (e: PointerEvent) => {
		if (!fingers.delete(e.pointerId) || fingers.size) return;
		on.release();
		if (!moved && e.type === 'pointerup') on.tap(e.clientX, e.clientY);
		start = null;
	};
	canvas.addEventListener('pointerup', end);
	canvas.addEventListener('pointercancel', end);
	canvas.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault();
			// a trackpad pinch arrives as ctrl + wheel with small steps
			const step = e.deltaMode ? e.deltaY * 30 : e.deltaY;
			on.zoom(Math.exp(-step * (e.ctrlKey ? 0.012 : 0.0016)));
		},
		{ passive: false },
	);
	wireKeys(on);
}

function wireKeys(on: ControlHandlers) {
	const keys: Record<string, () => void> = {
		ArrowLeft: () => on.turn(-40, 0),
		ArrowRight: () => on.turn(40, 0),
		ArrowUp: () => on.turn(0, -40),
		ArrowDown: () => on.turn(0, 40),
		'+': () => on.zoom(1.25),
		'-': () => on.zoom(0.8),
	};
	addEventListener('keydown', (e) => {
		if (!keys[e.key] || e.ctrlKey || e.metaKey || e.altKey) return;
		e.preventDefault();
		keys[e.key]();
		on.release();
	});
}
