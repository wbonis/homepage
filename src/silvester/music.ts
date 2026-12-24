// Plays the melody in the arrangement of the current era. Events are booked a little ahead on
// the audio clock; since all arrangements share tempo and length, an era change just takes the
// notes from another list. The finale and the flight have recordings instead.
import { type Audio, type Graph, noise, tone } from '../greetings/audio.ts';
import { arrange, BPM, type Event, LENGTH, STYLES, type Style, type Voice } from './arrange.ts';
import { createRecordings, type Take } from './recordings.ts';

const BEAT = 60 / BPM;
const AHEAD = 0.25;
const TICK_MS = 60;

interface Wave {
	type: OscillatorType;
	/** multiple of the note, cents apart, share of the level */
	ratio?: number;
	cents?: number;
	level?: number;
}
interface Patch {
	partials: readonly Wave[];
	gain: number;
	attack: number;
	/** 0 = held for the whole note, otherwise seconds until it has faded */
	decay: number;
	/** low pass in Hz, from -> to */
	filter?: readonly [number, number];
	/** straight to the speakers, without the hall */
	dry?: boolean;
	vibrato?: number;
}

const PATCHES: { readonly [V in Voice]?: Patch } = {
	beep: { partials: [{ type: 'square' }], gain: 0.07, attack: 0.002, decay: 0, dry: true },
	reed: {
		partials: [{ type: 'square' }, { type: 'sawtooth', cents: 9, level: 0.4 }],
		gain: 0.06,
		attack: 0.02,
		decay: 0,
		filter: [2600, 2200],
		dry: true,
		vibrato: 14,
	},
	plonk: { partials: [{ type: 'triangle' }], gain: 0.13, attack: 0.003, decay: 0.22, dry: true },
	saw: {
		partials: [-14, -5, 5, 14].map((cents) => ({ type: 'sawtooth' as const, cents, level: 0.4 })),
		gain: 0.09,
		attack: 0.01,
		decay: 0,
		filter: [5200, 1500],
	},
	subbass: { partials: [{ type: 'triangle' }], gain: 0.3, attack: 0.008, decay: 0.42, dry: true },
	chip: { partials: [{ type: 'square' }], gain: 0.045, attack: 0.002, decay: 0.12, dry: true },
	wobble: {
		partials: [-8, 8].map((cents) => ({ type: 'sawtooth' as const, cents, level: 0.6 })),
		gain: 0.17,
		attack: 0.01,
		decay: 0,
		filter: [1500, 160],
		dry: true,
	},
	synth: {
		partials: [
			{ type: 'sawtooth', cents: -7, level: 0.5 },
			{ type: 'sawtooth', cents: 7, level: 0.5 },
			{ type: 'square', ratio: 0.5, level: 0.25 },
		],
		gain: 0.085,
		attack: 0.015,
		decay: 0,
		filter: [3400, 1700],
		vibrato: 8,
	},
	pluck: {
		partials: [{ type: 'triangle' }, { type: 'sawtooth', ratio: 2, level: 0.15 }],
		gain: 0.14,
		attack: 0.003,
		decay: 0.4,
		filter: [3800, 700],
	},
	whistle: {
		partials: [{ type: 'sine' }, { type: 'sine', ratio: 2, level: 0.06 }],
		gain: 0.09,
		attack: 0.04,
		decay: 0,
		vibrato: 22,
	},
	glocken: {
		partials: [{ type: 'sine' }, { type: 'sine', ratio: 2.76, level: 0.3 }],
		gain: 0.1,
		attack: 0.002,
		decay: 1.1,
	},
	piano: {
		partials: [
			{ type: 'triangle' },
			{ type: 'sine', ratio: 2, level: 0.35 },
			{ type: 'sine', ratio: 3.01, level: 0.12 },
		],
		gain: 0.17,
		attack: 0.004,
		decay: 2.1,
		filter: [3600, 500],
	},
	strings: {
		partials: [-9, 0, 8].map((cents) => ({ type: 'sawtooth' as const, cents, level: 0.4 })),
		gain: 0.035,
		attack: 0.35,
		decay: 0,
		filter: [900, 1900],
		vibrato: 9,
	},
	glass: {
		partials: [{ type: 'sine' }, { type: 'sine', ratio: 3, level: 0.12, cents: 5 }],
		gain: 0.12,
		attack: 0.05,
		decay: 2.6,
	},
};

function playPatch(g: Graph, p: Patch, e: Event, t: number) {
	const held = e.beats * BEAT * 0.94;
	const end = t + (p.decay || held);
	const env = g.ctx.createGain();
	env.gain.value = 0;
	env.gain.setValueAtTime(0.0001, t);
	env.gain.linearRampToValueAtTime(p.gain * e.level, t + Math.min(p.attack, held / 2));
	if (p.decay) env.gain.exponentialRampToValueAtTime(0.0001, end);
	else {
		env.gain.setValueAtTime(p.gain * e.level, end - Math.min(0.05, held / 4));
		env.gain.linearRampToValueAtTime(0, end + 0.12);
	}
	let out: AudioNode = env;
	if (p.filter) {
		const low = g.ctx.createBiquadFilter();
		low.frequency.setValueAtTime(p.filter[0], t);
		low.frequency.exponentialRampToValueAtTime(p.filter[1], end);
		out = low;
		low.connect(env);
	}
	env.connect(p.dry ? g.master : g.music);
	for (const { type, ratio = 1, cents = 0, level = 1 } of p.partials) {
		const osc = g.ctx.createOscillator();
		const share = g.ctx.createGain();
		osc.type = type;
		osc.frequency.value = e.freq * ratio;
		osc.detune.value = cents;
		share.gain.value = level;
		if (p.vibrato) {
			osc.detune.setValueAtTime(cents, t + 0.18);
			for (let i = 1; t + 0.18 + i * 0.09 < end; i++)
				osc.detune.linearRampToValueAtTime(
					cents + (i % 2 ? p.vibrato : -p.vibrato),
					t + 0.18 + i * 0.09,
				);
		}
		osc.connect(share).connect(out);
		osc.start(t);
		osc.stop(end + 0.15);
	}
}

function playDrum(g: Graph, e: Event, t: number) {
	const at = t - g.ctx.currentTime;
	const l = e.level;
	if (e.voice === 'kick') tone(g, { at, freq: 150, slideTo: 42, dur: 0.24, gain: 0.42 * l });
	if (e.voice === 'snare') noise(g, { at, freq: 1900, dur: 0.14, gain: 0.2 * l });
	if (e.voice === 'hat') noise(g, { at, freq: 9000, dur: 0.05, gain: 0.12 * l });
	if (e.voice === 'clap')
		for (const late of [0, 0.012, 0.026])
			noise(g, { at: at + late, freq: 1300, dur: 0.1, gain: 0.16 * l });
}

export function playEvent(g: Graph, e: Event, t: number) {
	const patch = PATCHES[e.voice];
	if (patch) playPatch(g, patch, e, t);
	else playDrum(g, e, Math.max(t, g.ctx.currentTime));
}

/** A style of the melody, a take of the orchestra, or silence */
export type Moment = { style: Style } | { take: Take } | null;

export function createMusic(audio: Audio, moment: () => Moment) {
	const parts = new Map(STYLES.map((s) => [s, arrange(s)]));
	const recordings = createRecordings();
	/** audio time of beat 0 of this round */
	let start = 0;
	let booked = 0;
	let silent = true;

	function book(g: Graph, style: Style) {
		const now = g.ctx.currentTime;
		// after silence or a hidden tab: begin the tune anew
		if (silent || start + booked * BEAT < now - 1) {
			silent = false;
			start = now + 0.08;
			booked = 0;
		}
		const until = (now + AHEAD - start) / BEAT;
		for (const e of parts.get(style) ?? [])
			if (e.at >= booked && e.at < until) playEvent(g, e, start + e.at * BEAT);
		booked = Math.max(booked, until);
		if (booked < LENGTH) return;
		start += LENGTH * BEAT;
		booked = 0;
	}

	function tick(g: Graph) {
		const now = moment();
		recordings.play(g, now && 'take' in now ? now.take : null);
		if (now && 'style' in now) book(g, now.style);
		else silent = true;
	}
	setInterval(() => audio.play(tick), TICK_MS);
	return { load: recordings.load };
}
