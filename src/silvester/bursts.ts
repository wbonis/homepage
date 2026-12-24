// The rockets in the air: which are flying, which light they throw, when the next one starts
// on its own. Drawing happens in the shader.
import type { Vec3 } from '../greetings/mat.ts';
import { type EraId, ERAS } from './timeline.ts';

export const CLIMB = 1.15;
const LIFE = 5;
const MAX = 12;

export const SHAPES = { ball: 0, ring: 1, willow: 2, heart: 3, palm: 4 } as const;

export interface Rocket {
	at: Vec3;
	/** seconds since the burst, negative on the way up */
	age: number;
	seed: number;
	shape: number;
	power: number;
	colors: readonly [Vec3, Vec3];
	popped: boolean;
}

const PURE: readonly Vec3[] = [
	[1, 1, 0],
	[0, 1, 1],
	[1, 0, 1],
	[0, 1, 0],
	[1, 0, 0],
	[1, 1, 1],
];
const FLAT: readonly Vec3[] = [
	[0.91, 0.3, 0.24],
	[0.1, 0.74, 0.61],
	[0.95, 0.77, 0.06],
	[0.93, 0.94, 0.95],
	[0.61, 0.35, 0.71],
];
const LIGHT: readonly Vec3[] = [
	[1, 0.24, 0.2],
	[1, 0.62, 0.22],
	[0.3, 0.55, 1],
	[0.25, 0.95, 0.55],
	[0.8, 0.35, 1],
	[1, 0.85, 0.6],
	[0.3, 0.9, 1],
];
const PALETTES: Partial<Record<EraId, readonly Vec3[]>> = {
	btx: PURE,
	demo: PURE,
	web: PURE,
	poly: PURE,
	flat: FLAT,
};
const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function createBursts(onPop: (rocket: Rocket) => void) {
	let rockets: Rocket[] = [];
	let wait = 1.5;

	function launch(at: Vec3, era: number, power = 0.8 + Math.random() * 0.5) {
		const colors = PALETTES[ERAS[era].id] ?? LIGHT;
		const roll = Math.random();
		const shape = [0.45, 0.6, 0.78, 0.86].findIndex((limit) => roll < limit);
		rockets = [
			...rockets.slice(-(MAX - 1)),
			{
				at,
				age: -CLIMB,
				seed: Math.random() * 100,
				shape: shape < 0 ? SHAPES.palm : shape,
				power,
				colors: [any(colors), any(colors)],
				popped: false,
			},
		];
	}

	return {
		get list(): readonly Rocket[] {
			return rockets;
		},
		launch,
		/** `rate`: rockets per second that start by themselves, `spot` where */
		step(dt: number, rate: number, era: number, spot: () => Vec3) {
			wait -= dt * rate;
			if (wait <= 0) {
				wait = 0.5 + Math.random();
				launch(spot(), era);
			}
			for (const r of rockets) {
				r.age += dt;
				if (r.age < 0 || r.popped) continue;
				r.popped = true;
				onPop(r);
			}
			rockets = rockets.filter((r) => r.age < LIFE);
		},
		clear() {
			rockets = [];
		},
		/** The four newest explosions as lamps for city, smoke and river */
		flashes(calm: boolean) {
			const lamps = new Float32Array(16);
			const colors = new Float32Array(12);
			const bright = rockets.filter((r) => r.age >= 0 && r.age < 2.5).slice(-4);
			bright.forEach((r, i) => {
				const rise = Math.min(1, r.age / (calm ? 0.5 : 0.12));
				lamps.set([...r.at, rise * Math.exp(-r.age * 1.9) * r.power * (calm ? 0.5 : 1)], i * 4);
				colors.set(r.shape === SHAPES.willow ? [1, 0.7, 0.35] : r.colors[0], i * 3);
			});
			return { lamps, colors };
		},
	};
}
export type Bursts = ReturnType<typeof createBursts>;
