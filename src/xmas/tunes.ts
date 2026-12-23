// The tunes, all in the public domain, and their arrangement. Notation: "E5:1.5" = note:beats,
// "-" = rest; chords "Gm:3" or "C7:2" in the same way.

export interface Note {
	/** Hz, 0 = rest */
	freq: number;
	beats: number;
}
export interface Tune {
	bpm: number;
	notes: string;
	chords: string;
	/** sleigh bells and "dum-ba-dum-ba" instead of quiet humming */
	festive?: boolean;
}
/** Melody, the big elf's "dum", short "ba", long "hm", sleigh bells */
export type Voice = 'lead' | 'dum' | 'ba' | 'hum' | 'bells';
export interface Event {
	/** beats from the start */
	at: number;
	beats: number;
	voice: Voice;
	freq: number;
	/** 0..1 */
	level: number;
}

const TANNE =
	'C4:1 F4:.75 F4:.25 F4:1.5 G4:.5 A4:.75 A4:.25 A4:1.5 A4:.5 G4:.5 A4:.5 Bb4:1 E4:1 G4:1 F4:1';
const TANNE_CHORDS = 'F:3 F:3 Gm:1 C7:3 F:1';
const DECK =
	'C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 F4:1 E4:1 F4:2';
const DECK_CHORDS = 'F:4 F:4 C7:2 F:2 C7:2 F:2';

export const TUNES = {
	/** Franz Xaver Gruber, 1818 */
	stille: {
		bpm: 80,
		notes: `G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3
			A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1
			G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3
			C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:6`,
		chords: `C:3 C:3 C:3 C:3 G7:3 G7:3 C:3 C:3 F:3 F:3 C:3 C:3 F:3 F:3 C:3 C:3
			G7:3 G7:3 C:3 Am:3 C:3 G7:3 C:6`,
	},
	/** Silesian folk song, 16th century */
	tannenbaum: {
		bpm: 96,
		notes: `${TANNE} ${TANNE} -:.5 C5:.5 C5:.5 A4:.5 D5:1.5 C5:.5 C5:.5 Bb4:.5
			Bb4:1.5 Bb4:.5 Bb4:.5 G4:.5 C5:1.5 Bb4:.5 Bb4:.5 A4:.5 A4:1 ${TANNE} -:4`,
		chords: `-:1 ${TANNE_CHORDS} F:1 ${TANNE_CHORDS} F:1 F:3 C7:3 C7:3 F:3 ${TANNE_CHORDS} F:4`,
	},
	/** James Lord Pierpont, 1857 */
	jingle: {
		bpm: 184,
		festive: true,
		notes: `E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
			F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2
			E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
			F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:8`,
		chords: `C:4 C:4 C:4 C:4 F:4 C:4 D7:4 G7:4 C:4 C:4 C:4 C:4 F:4 C:4 G7:4 C:8`,
	},
	/** Welsh, 16th century */
	deck: {
		bpm: 168,
		festive: true,
		notes: `${DECK} ${DECK} G4:1.5 A4:.5 Bb4:1 G4:1 A4:1.5 Bb4:.5 C5:1 G4:1
			A4:.5 B4:.5 C5:1 D5:.5 E5:.5 F5:1 E5:1 D5:1 C5:2
			C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5
			A4:1 G4:1 F4:2 -:4`,
		chords: `${DECK_CHORDS} ${DECK_CHORDS} C7:4 F:3 C:1 F:4 C:1 G7:1 C:2
			F:4 F:4 Bb:2 F:2 F:1 C7:1 F:2 F:4`,
	},
} as const satisfies Record<string, Tune>;

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const step = (name: string) => STEPS[name[0]] - (name[1] === 'b' ? 1 : 0);
const tokens = (text: string) =>
	text
		.trim()
		.split(/\s+/)
		.map((token) => token.split(':'))
		.map(([name, beats]) => ({ name, beats: Number(beats) }));

export function parseNotes(text: string): Note[] {
	return tokens(text).map(({ name, beats }) => {
		if (name === '-') return { freq: 0, beats };
		return { freq: hertz(12 * (Number(name.at(-1)) + 1) + step(name)), beats };
	});
}

/** Chord tones as MIDI numbers from the root below middle C upward; empty for a rest. */
export function parseChords(text: string): { tones: number[]; beats: number }[] {
	return tokens(text).map(({ name, beats }) => {
		if (name === '-') return { tones: [], beats };
		const root = 48 + step(name);
		const third = name.includes('m') ? 3 : 4;
		const tones = [root, root + third, root + 7, ...(name.endsWith('7') ? [root + 10] : [])];
		return { tones, beats };
	});
}

/** Quiet: one deep "dum" per bar, two soft "ba" after it. */
function lullaby(tones: readonly number[], at: number, beats: number): Event[] {
	const dum: Event = { at, beats: 1, voice: 'dum', freq: hertz(tones[0]), level: 0.8 };
	const after = Array.from({ length: Math.max(0, Math.ceil(beats) - 1) }, (_, i) => i + 1)
		.filter((beat) => beat % 3)
		.flatMap((beat) =>
			tones.slice(1, 3).map(
				(m): Event => ({
					at: at + beat,
					beats: 0.5,
					voice: 'ba',
					freq: hertz(m + 12),
					level: 0.8,
				}),
			),
		);
	return [dum, ...after];
}

/** Festive: "dum" on the beat, "ba" on the off-beat, bells on both. */
function march(tones: readonly number[], at: number, beats: number): Event[] {
	return Array.from({ length: Math.round(beats) }, (_, i): Event[] => {
		const now = at + i;
		const bell: Event = { at: now, beats: 0.5, voice: 'bells', freq: 0, level: i % 2 ? 0.6 : 1 };
		const low = hertz(i % 4 ? tones[2] - 12 : tones[0]);
		if (i % 2 === 0) return [bell, { at: now, beats: 0.8, voice: 'dum', freq: low, level: 1 }];
		const stab = tones.map(
			(m): Event => ({ at: now, beats: 0.5, voice: 'ba', freq: hertz(m + 12), level: 1 }),
		);
		return [bell, ...stab];
	}).flat();
}

/** The whole tune as events, sorted by time, and its length in beats. */
export function arrange(tune: Tune): { events: Event[]; beats: number } {
	const events: Event[] = [];
	let at = 0;
	for (const { freq, beats } of parseNotes(tune.notes)) {
		if (freq) events.push({ at, beats, voice: 'lead', freq, level: at % 1 ? 0.8 : 1 });
		at += beats;
	}
	let bar = 0;
	for (const { tones, beats } of parseChords(tune.chords)) {
		if (tones.length) {
			events.push(...(tune.festive ? march : lullaby)(tones, bar, beats));
			for (const m of tones.slice(0, 3))
				events.push({ at: bar, beats, voice: 'hum', freq: hertz(m + 12), level: 1 });
		}
		bar += beats;
	}
	return { events: events.sort((a, b) => a.at - b.at), beats: Math.max(at, bar) };
}
