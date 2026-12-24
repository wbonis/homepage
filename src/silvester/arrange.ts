// One melody, arranged for every era up to the finale; from there on an orchestra plays
// (recordings.ts). All arrangements share tempo and length, so the player can
// change from one to the next in the middle of a bar.
import { hertz, parseChords, parseNotes } from '../greetings/notation.ts';

export const BPM = 104;

const VERSE = `C4:1 F4:1.5 F4:.5 F4:1 A4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 F4:.5 A4:1 C5:1 D5:3 D5:1
	C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 D4:.5 D4:1 C4:1 F4:3`;
const CHORUS = `D5:1 C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 D5:1 C5:1.5 A4:.5 A4:1 C5:1 D5:3 D5:1
	C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 D4:.5 D4:1 C4:1 F4:3`;

/** "Auld Lang Syne", Scottish folk song, 18th century */
export const MELODY = `${VERSE} ${CHORUS}`;
export const CHORDS = `-:1 F:4 C7:4 F:4 Bb:4 F:4 C7:4 Dm:2 C7:2 F:4
	F:4 C7:4 F:4 Bb:4 F:4 C7:4 Dm:2 C7:2 F:3`;
export const LENGTH = 64;

export type Voice =
	| 'beep'
	| 'reed'
	| 'plonk'
	| 'saw'
	| 'subbass'
	| 'wobble'
	| 'chip'
	| 'synth'
	| 'pluck'
	| 'whistle'
	| 'glocken'
	| 'piano'
	| 'strings'
	| 'glass'
	| 'kick'
	| 'snare'
	| 'hat'
	| 'clap';

export interface Event {
	/** beats from the start */
	at: number;
	beats: number;
	voice: Voice;
	/** Hz, 0 for drums without a pitch */
	freq: number;
	/** 0..1 */
	level: number;
}

function lead(voice: Voice, level: number, octave = 0): Event[] {
	let at = 0;
	return parseNotes(MELODY).map(({ freq, beats }) => {
		const e: Event = { at, beats, voice, freq: freq * 2 ** octave, level };
		at += beats;
		return e;
	});
}

/** `beats` within a bar of four; the tune has a pickup of one beat. */
function drum(voice: Voice, beats: readonly number[], level: number): Event[] {
	return Array.from({ length: 16 }, (_, bar) => 1 + bar * 4)
		.flatMap((bar) => beats.map((b) => bar + b))
		.filter((at) => at < LENGTH)
		.map((at) => ({ at, beats: 0.25, voice, freq: 0, level }));
}

export const STYLES = [
	'btx',
	'demo',
	'web',
	'poly',
	'flash',
	'photo',
	'flat',
	'call',
	'real',
	'light',
] as const;
export type Style = (typeof STYLES)[number];

interface Chord {
	at: number;
	beats: number;
	tones: readonly number[];
}

function chords(): Chord[] {
	let at = 0;
	return parseChords(CHORDS)
		.map(({ tones, beats }) => {
			const chord = { at, beats, tones };
			at += beats;
			return chord;
		})
		.filter((c) => c.tones.length > 0);
}

/** A chord tone per step, `order` picks which one. */
function broken(voice: Voice, step: number, order: readonly number[], lift: number, level: number) {
	return chords().flatMap((c) =>
		Array.from({ length: Math.floor(c.beats / step) }, (_, i): Event => {
			const n = order[i % order.length];
			const tone = c.tones[n % 3] + 12 * Math.floor(n / 3) + lift;
			return { at: c.at + i * step, beats: step, voice, freq: hertz(tone), level };
		}),
	);
}

function held(voice: Voice, lift: number, level: number): Event[] {
	return chords().flatMap((c) =>
		c.tones.map((m): Event => ({ ...c, voice, freq: hertz(m + lift), level })),
	);
}

function bass(voice: Voice, step: number, offset: number, level: number, lift = -12): Event[] {
	return broken(voice, step, [0], lift, level)
		.map((e) => ({ ...e, at: e.at + offset }))
		.filter((e) => e.at < LENGTH);
}

const PARTS: Record<Style, () => Event[]> = {
	btx: () => lead('beep', 0.7),
	demo: () => [
		...lead('beep', 0.6, 1),
		// three notes so fast that they sound like a chord
		...broken('chip', 0.125, [0, 1, 2], 12, 0.6),
		...bass('chip', 0.5, 0, 0.9, 0),
		...drum('kick', [0, 2, 2.5], 0.6),
		...drum('snare', [1, 3], 0.5),
	],
	web: () => [
		...lead('reed', 0.7),
		...broken('plonk', 0.5, [0, 1, 2, 1], 12, 0.4),
		...bass('subbass', 2, 0, 0.6),
		...drum('hat', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 0.5),
		...drum('snare', [1, 3, 3.5], 0.5),
		...drum('kick', [0, 2], 0.5),
	],
	poly: () => [
		...lead('synth', 0.7),
		...broken('plonk', 0.25, [0, 2, 1, 3, 2, 4, 3, 1], 24, 0.4),
		...bass('subbass', 1, 0, 0.8),
		...drum('kick', [0, 0.75, 2.5], 0.8),
		...drum('snare', [1, 1.75, 2.25, 3, 3.75], 0.45),
		...drum('hat', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], 0.6),
	],
	flash: () => [
		...lead('saw', 0.75),
		...bass('subbass', 1, 0.5, 0.8),
		...broken('plonk', 0.25, [0, 2, 3, 5], 12, 0.3),
		...drum('kick', [0, 1, 2, 3], 1),
		...drum('hat', [0.5, 1.5, 2.5, 3.5], 0.8),
		...drum('clap', [1, 3], 0.7),
	],
	photo: () => [
		...lead('saw', 0.5, 1),
		...bass('wobble', 1, 0, 1, 0),
		...drum('kick', [0, 1.5], 1),
		...drum('snare', [2], 1),
		...drum('hat', [0.5, 1, 2.5, 3, 3.25, 3.5], 0.5),
	],
	flat: () => [
		...lead('whistle', 0.7, 1),
		...lead('glocken', 0.35, 1),
		...broken('pluck', 0.5, [0, 2, 3, 2, 1, 2, 3, 2], 12, 0.7),
		...bass('subbass', 2, 0, 0.4),
		...drum('clap', [1, 3], 0.6),
		...drum('kick', [0, 2.5], 0.45),
	],
	// every fifth note is lost on the way
	call: () => [
		...lead('reed', 0.6).filter((_, i) => i % 5 !== 3),
		...broken('piano', 1, [0, 2, 1, 2], 12, 0.35).filter((_, i) => i % 7 !== 4),
	],
	real: () => [
		...lead('piano', 0.95),
		...broken('piano', 0.5, [0, 2, 3, 4, 5, 4, 3, 2], 0, 0.42),
		...held('strings', 12, 0.5),
		...bass('piano', 4, 0, 0.6),
	],
	light: () => [
		...lead('glass', 0.6, 1),
		...held('strings', 12, 0.75),
		...held('strings', 0, 0.5),
		...broken('glass', 1, [3, 5, 4], 24, 0.2),
	],
};

/** All notes of an era, sorted by time. */
export function arrange(style: Style): Event[] {
	return PARTS[style]().sort((a, b) => a.at - b.at);
}
