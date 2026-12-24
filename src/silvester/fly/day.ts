// The first day of the year, from sunrise over the sea to neon at night. `day` runs 0..1 and
// moves on with every ring; all colors are light (tone mapped at the end).
import type { Vec3 } from '../../greetings/mat.ts';

export interface Sky {
	/** direction to the sun */
	sun: Vec3;
	sunColor: Vec3;
	zenith: Vec3;
	horizon: Vec3;
	/** the horizon below the sun */
	glow: Vec3;
	ambient: Vec3;
	/** 0 day .. 1 neon */
	night: number;
	haze: number;
}
/** azimuth (0 east, PI/2 south, PI west) and height of the sun, then the colors */
interface Key extends Omit<Sky, 'sun'> {
	at: number;
	turn: number;
	height: number;
}

const KEYS: readonly Key[] = [
	{
		at: 0,
		turn: -0.35,
		height: 0.2,
		sunColor: [3.7, 2.15, 1.05],
		zenith: [0.1, 0.24, 0.56],
		horizon: [0.95, 0.56, 0.42],
		glow: [1.7, 0.78, 0.3],
		ambient: [0.4, 0.4, 0.54],
		night: 0.05,
		haze: 0.00016,
	},
	{
		at: 0.34,
		turn: 1.1,
		height: 0.85,
		sunColor: [2.9, 2.6, 2.1],
		zenith: [0.045, 0.2, 0.62],
		horizon: [0.42, 0.68, 0.88],
		glow: [0.75, 0.8, 0.8],
		ambient: [0.3, 0.38, 0.5],
		night: 0,
		haze: 0.0001,
	},
	{
		at: 0.62,
		turn: 2.85,
		height: 0.27,
		sunColor: [4.0, 2.1, 0.9],
		zenith: [0.1, 0.2, 0.55],
		horizon: [1, 0.55, 0.4],
		glow: [1.9, 0.8, 0.28],
		ambient: [0.42, 0.38, 0.54],
		night: 0.12,
		haze: 0.00016,
	},
	{
		at: 0.84,
		turn: 3.12,
		height: 0.075,
		sunColor: [3.6, 1.05, 0.6],
		zenith: [0.06, 0.05, 0.27],
		horizon: [0.72, 0.17, 0.3],
		glow: [1.7, 0.42, 0.14],
		ambient: [0.27, 0.17, 0.36],
		night: 0.62,
		haze: 0.0002,
	},
	{
		at: 1,
		turn: 3.2,
		height: -0.1,
		sunColor: [0.05, 0.02, 0.05],
		zenith: [0.006, 0.009, 0.05],
		horizon: [0.085, 0.035, 0.17],
		glow: [0.34, 0.07, 0.2],
		ambient: [0.085, 0.08, 0.19],
		night: 1,
		haze: 0.0002,
	},
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
	mix(a[0], b[0], t),
	mix(a[1], b[1], t),
	mix(a[2], b[2], t),
];

export function skyAt(day: number): Sky {
	const next = Math.max(
		1,
		KEYS.findIndex((k) => k.at >= day),
	);
	const [a, b] = [KEYS[next - 1], KEYS[next]];
	const t = Math.min(1, Math.max(0, (day - a.at) / (b.at - a.at)));
	const [turn, height] = [mix(a.turn, b.turn, t), mix(a.height, b.height, t)];
	return {
		sun: [Math.cos(turn) * Math.cos(height), Math.sin(height), Math.sin(turn) * Math.cos(height)],
		sunColor: mix3(a.sunColor, b.sunColor, t),
		zenith: mix3(a.zenith, b.zenith, t),
		horizon: mix3(a.horizon, b.horizon, t),
		glow: mix3(a.glow, b.glow, t),
		ambient: mix3(a.ambient, b.ambient, t),
		night: mix(a.night, b.night, t),
		haze: mix(a.haze, b.haze, t),
	};
}
