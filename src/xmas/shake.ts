// How hard the globe is being shaken, 0..1. Fed by the motion sensor, by dragging and by the
// button; it calms down by itself in step().

export interface ShakeMeter {
	readonly energy: number;
	/** Acceleration in m/s², with or without gravity: only changes count */
	push(x: number, y: number, z: number): void;
	/** Direct kick, 0..1 */
	kick(amount: number): void;
	step(dt: number): void;
}

/** Change between two samples below this is a hand holding a phone, not a shake */
const REST = 4;

export function createShakeMeter(): ShakeMeter {
	let energy = 0;
	let last: readonly [number, number, number] | null = null;
	const kick = (amount: number) => {
		energy = Math.min(1, energy + Math.max(0, amount));
	};
	return {
		get energy() {
			return energy;
		},
		push(x, y, z) {
			if (last) {
				const jerk = Math.hypot(x - last[0], y - last[1], z - last[2]);
				if (jerk > REST) kick((jerk - REST) * 0.012);
			}
			last = [x, y, z];
		},
		kick,
		step(dt) {
			energy *= Math.exp(-dt * 0.55);
			if (energy < 0.001) energy = 0;
		},
	};
}

type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Must run inside a tap: iOS asks the user. Resolves to true when the sensor may be used. */
export async function listenToMotion(meter: ShakeMeter): Promise<boolean> {
	if (typeof DeviceMotionEvent === 'undefined') return false;
	const { requestPermission } = DeviceMotionEvent as unknown as MotionPermission;
	try {
		if (requestPermission && (await requestPermission.call(DeviceMotionEvent)) !== 'granted')
			return false;
	} catch {
		return false;
	}
	addEventListener('devicemotion', (e) => {
		const a = e.accelerationIncludingGravity;
		if (a?.x != null && a.y != null && a.z != null) meter.push(a.x, a.y, a.z);
	});
	return true;
}
