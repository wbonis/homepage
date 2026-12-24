// "Auld Lang Syne", played by the marble: where along the chimes it passes at each note.
import { chimePath } from './course.ts';
import { spotAt, type Spot } from './path.ts';

/** Measured: seconds after the marble starts (every half second) -> meters along the chimes */
const TIMETABLE = [
	1.06, 1.95, 3.04, 4.62, 6.32, 8.62, 11.2, 13.82, 16.71, 19.89, 23.06, 26.45, 29.9, 33.25, 37.18,
	40.89, 44.4, 48.09, 51.51, 53.5,
];
const BEAT = 0.59;
const FIRST = 1.25;

/** Half tones from C4, and beats */
const TUNE = [
	[0, 1],
	[5, 1.5],
	[5, 0.5],
	[5, 1],
	[9, 1],
	[7, 1.5],
	[5, 0.5],
	[7, 1],
	[9, 1],
	[5, 1.5],
	[5, 0.5],
	[9, 1],
	[12, 1],
	[14, 1],
] as const;

export interface Chime {
	spot: Spot;
	/** Meters along the chimes */
	from: number;
	freq: number;
}

export function placeAt(seconds: number): number {
	const i = Math.min(TIMETABLE.length - 2, Math.floor(seconds * 2));
	return TIMETABLE[i] + (TIMETABLE[i + 1] - TIMETABLE[i]) * (seconds * 2 - i);
}

export const chimes: readonly Chime[] = TUNE.map(([tone], i) => {
	const beats = TUNE.slice(0, i).reduce((sum, [, b]) => sum + b, 0);
	const from = placeAt(FIRST + beats * BEAT);
	return { spot: spotAt(chimePath, from), from, freq: 261.63 * 2 ** (tone / 12) };
});

/** Has the marble gone through this gate? */
export function passed(at: { x: number; y: number; z: number }, gate: number): boolean {
	const { spot } = chimes[gate];
	const [dx, dz] = [at.x - spot.at[0], at.z - spot.at[2]];
	return dx * spot.ahead[0] + dz * spot.ahead[2] > 0 && Math.hypot(dx, dz) < 4;
}
