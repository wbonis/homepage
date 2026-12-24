// Tunes as text: "E5:1.5" = note:beats, "-" = rest; chords "Gm:3" or "C7:2" in the same way.

export interface Note {
	/** Hz, 0 = rest */
	freq: number;
	beats: number;
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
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
