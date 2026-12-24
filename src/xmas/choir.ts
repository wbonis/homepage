// The elves' choir. A voice is a buzzing tone through three resonances (formants); moving them
// makes syllables: "la", "di", "dum", "ba", "hm". Every elf has a throat size, a tuning and a
// sense of time of its own, and none of them has practised.
import type { Graph } from '../greetings/audio.ts';

type Vowel = 'a' | 'i' | 'o' | 'u' | 'm';
type Triple = readonly [number, number, number];

const FORMANTS: Record<Vowel, { hz: Triple; gain: Triple }> = {
	a: { hz: [820, 1350, 2800], gain: [1, 0.6, 0.22] },
	i: { hz: [330, 2350, 3100], gain: [1, 0.5, 0.3] },
	o: { hz: [480, 880, 2600], gain: [1, 0.55, 0.12] },
	u: { hz: [340, 760, 2400], gain: [1, 0.4, 0.08] },
	m: { hz: [260, 900, 2200], gain: [0.8, 0.08, 0.03] },
};

export interface Syllable {
	vowel: Vowel;
	/** ends with closed lips */
	hum?: boolean;
	/** a consonant in front: how closed the mouth starts */
	from?: Vowel;
	/** breath in front, as in "ha" */
	breath?: boolean;
}

export const SYLLABLES = {
	la: { vowel: 'a', from: 'i' },
	di: { vowel: 'i', from: 'm' },
	dum: { vowel: 'u', from: 'm', hum: true },
	ba: { vowel: 'a', from: 'm' },
	hm: { vowel: 'm' },
	oh: { vowel: 'o', from: 'u' },
	hi: { vowel: 'i', breath: true },
} as const satisfies Record<string, Syllable>;

export interface Sung {
	t: number;
	dur: number;
	freq: number;
	level: number;
	syllable: Syllable;
	/** throat: 1 = grown-up, higher = smaller elf */
	size: number;
	/** -1 left .. 1 right */
	pan?: number;
	/** frequency at the start (scoop, wrong note) and at the end (sigh, scream) */
	startFreq?: number;
	endFreq?: number;
	vibrato?: number;
	/** seconds from startFreq to freq */
	glide?: number;
}

/** The resonances swallow most of the tone: made up for here */
const LOUD = 1.9;

/** Loudness of the note, from the resonances to the hall. */
function mouth(g: Graph, s: Sung, end: number): AudioNode {
	const env = g.ctx.createGain();
	const pan = g.ctx.createStereoPanner();
	const level = s.level * LOUD;
	pan.pan.value = s.pan ?? 0;
	env.gain.value = 0;
	env.gain.setValueAtTime(0, s.t);
	env.gain.linearRampToValueAtTime(level, s.t + Math.min(0.045, s.dur / 3));
	env.gain.linearRampToValueAtTime(level * 0.75, Math.max(s.t + 0.06, end - 0.08));
	env.gain.linearRampToValueAtTime(0, end + 0.05);
	env.connect(pan).connect(g.music);
	return env;
}

function resonances(g: Graph, s: Sung, end: number, input: AudioNode, output: AudioNode) {
	const { vowel, from, hum } = s.syllable;
	const target = FORMANTS[vowel];
	const start = from ? FORMANTS[from] : target;
	const open = s.t + Math.min(0.07, s.dur / 3);
	const close = Math.max(open + 0.02, end - Math.min(0.16, s.dur / 2.5));
	for (const i of [0, 1, 2]) {
		const band = g.ctx.createBiquadFilter();
		const amount = g.ctx.createGain();
		band.type = 'bandpass';
		band.Q.value = [5, 9, 11][i];
		band.frequency.setValueAtTime(start.hz[i] * s.size, s.t);
		band.frequency.linearRampToValueAtTime(target.hz[i] * s.size, open);
		amount.gain.setValueAtTime(start.gain[i], s.t);
		amount.gain.linearRampToValueAtTime(target.gain[i], open);
		if (hum) {
			band.frequency.setValueAtTime(target.hz[i] * s.size, close);
			band.frequency.linearRampToValueAtTime(FORMANTS.m.hz[i] * s.size, end);
			amount.gain.setValueAtTime(target.gain[i], close);
			amount.gain.linearRampToValueAtTime(FORMANTS.m.gain[i], end);
		}
		input.connect(band).connect(amount).connect(output);
	}
}

export function sing(g: Graph, s: Sung) {
	const end = s.t + s.dur;
	const out = mouth(g, s, end);
	const throat = g.ctx.createOscillator();
	throat.type = 'sawtooth';
	throat.frequency.setValueAtTime(s.startFreq ?? s.freq * 0.95, s.t);
	throat.frequency.exponentialRampToValueAtTime(s.freq, s.t + Math.min(s.glide ?? 0.06, s.dur));
	if (s.endFreq) throat.frequency.exponentialRampToValueAtTime(s.endFreq, end + 0.05);
	const shiver = g.ctx.createOscillator();
	const depth = g.ctx.createGain();
	shiver.frequency.value = 5 + Math.random() * 1.4;
	depth.gain.setValueAtTime(0, s.t);
	depth.gain.linearRampToValueAtTime(s.vibrato ?? 18, s.t + 0.35);
	shiver.connect(depth).connect(throat.detune);
	resonances(g, s, end, throat, out);
	if (s.syllable.breath) {
		const air = g.ctx.createBufferSource();
		const thin = g.ctx.createGain();
		thin.gain.value = 0.5;
		air.buffer = g.noise;
		air.connect(thin);
		resonances(g, s, end, thin, out);
		air.start(s.t, Math.random());
		air.stop(s.t + 0.07);
	}
	for (const o of [throat, shiver]) {
		o.start(s.t);
		o.stop(end + 0.1);
	}
}

interface Elf {
	size: number;
	cents: number;
	late: number;
	pan: number;
	level: number;
}

/** The diligent one, the one who is always late, and the small one who sings too high. */
const LEADS: readonly Elf[] = [
	{ size: 1.18, cents: 0, late: 0, pan: -0.1, level: 1 },
	{ size: 1.05, cents: -34, late: 0.07, pan: -0.6, level: 0.65 },
	{ size: 1.42, cents: 30, late: 0.025, pan: 0.55, level: 0.6 },
];

const bend = (freq: number, cents: number) => freq * 2 ** (cents / 1200);
const chance = (p: number) => Math.random() < p;

export interface Line {
	t: number;
	dur: number;
	freq: number;
	level: number;
	/** 0 = nailed it, 1 = first rehearsal */
	sloppy: number;
	/** 1 = normal; upside down the elves get big, slow and deep */
	throat: number;
}

function leadSyllable(short: boolean): Syllable {
	if (short) return SYLLABLES.di;
	return chance(0.25) ? SYLLABLES.oh : SYLLABLES.la;
}

/** Melody, everybody together, more or less. */
export function singLead(g: Graph, l: Line) {
	const short = l.dur < 0.34;
	const syllable = leadSyllable(short);
	LEADS.forEach((elf, i) => {
		const freq = bend(l.freq, elf.cents * l.sloppy + (Math.random() - 0.5) * 24 * l.sloppy);
		// the wrong note, noticed halfway through
		const wrong = chance(0.07 * l.sloppy) ? 2 ** ((chance(0.5) ? 2 : -1) / 12) : 0;
		// voice breaks
		const crack = i === 2 && !short && chance(0.09 * l.sloppy) ? 1.9 : 0;
		sing(g, {
			t: l.t + elf.late * l.sloppy + Math.random() * 0.012,
			dur: l.dur * 0.92,
			freq,
			level: l.level * elf.level * 0.3,
			syllable,
			size: elf.size * l.throat,
			pan: elf.pan,
			startFreq: wrong ? freq * wrong : undefined,
			glide: wrong ? 0.22 : undefined,
			endFreq: crack ? freq * crack : undefined,
		});
	});
}

export function singDum(g: Graph, l: Line) {
	const freq = bend(l.freq, (Math.random() - 0.5) * 30 * l.sloppy);
	const dur = Math.min(l.dur, 0.55);
	const rest = { syllable: SYLLABLES.dum, size: 0.88 * l.throat, pan: 0.15, vibrato: 4 };
	sing(g, { t: l.t, dur, freq, level: l.level * 0.55, ...rest });
}

export function singBa(g: Graph, l: Line) {
	const [pan, freq] = [Math.random() - 0.5, bend(l.freq, (Math.random() - 0.5) * 30 * l.sloppy)];
	const dur = Math.min(l.dur, 0.2);
	sing(g, {
		t: l.t,
		dur,
		freq,
		level: l.level * 0.24,
		syllable: SYLLABLES.ba,
		size: 1.2 * l.throat,
		pan,
	});
}

export function singHum(g: Graph, l: Line) {
	const [pan, freq] = [Math.random() - 0.5, bend(l.freq, (Math.random() - 0.5) * 36 * l.sloppy)];
	const dur = l.dur * 0.97;
	sing(g, {
		t: l.t,
		dur,
		freq,
		level: l.level * 0.11,
		syllable: SYLLABLES.hm,
		size: 1.1 * l.throat,
		pan,
	});
}

/** "Hihihi", after a song that went as expected */
export function giggle(g: Graph, t: number, throat: number) {
	const top = 620 + Math.random() * 160;
	for (let i = 0; i < 5; i++) {
		const freq = top * 0.93 ** i * throat;
		const rest = { syllable: SYLLABLES.hi, size: 1.45 * throat, pan: 0.5, vibrato: 0 };
		sing(g, { t: t + i * 0.13, dur: 0.08, freq, level: 0.16, endFreq: freq * 0.85, ...rest });
	}
}

/** The globe is being shaken and seven elves notice */
export function scream(g: Graph) {
	const now = g.ctx.currentTime;
	for (let i = 0; i < 7; i++) {
		const freq = 420 + i * 75 + Math.random() * 90;
		sing(g, {
			t: now + Math.random() * 0.16,
			dur: 0.8 + Math.random() * 0.7,
			freq: freq * 1.5,
			startFreq: freq,
			glide: 0.28,
			endFreq: freq * 0.6,
			level: 0.3,
			syllable: SYLLABLES.ba,
			size: 1.05 + (i % 4) * 0.13,
			pan: (i / 6) * 1.6 - 0.8,
			vibrato: 90,
		});
	}
}
