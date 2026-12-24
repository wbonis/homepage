// The cues: matches, bells, bangs. The music itself is in music.ts.
import { type Audio, type Graph, noise, tone } from '../greetings/audio.ts';
import { scream } from './choir.ts';
import type { Effect } from './gags.ts';
import { createMusic, type Mood } from './music.ts';

/** One small bell: a pure tone with a quick bright overtone. */
function tine(g: Graph, freq: number, at = 0, gain = 0.22) {
	tone(g, { freq: freq * 2, at, dur: 1.5, gain });
	tone(g, { freq: freq * 4, at, dur: 0.5, gain: gain * 0.3 });
	tone(g, { freq: freq * 10.8, at, dur: 0.08, gain: gain * 0.15 });
}

const chord = (g: Graph, freqs: readonly number[], step: number, gain = 0.2) =>
	freqs.forEach((f, i) => tine(g, f, i * step, gain));

export function createSound(audio: Audio, mood: () => Mood) {
	const music = createMusic(audio, mood);
	let quietUntil = 0;

	const effects: Partial<Record<Effect, (g: Graph) => void>> = {
		smoke: (g) => noise(g, { freq: 300, sweepTo: 120, dur: 0.7, gain: 0.5 }),
		blackout: (g) => {
			tone(g, { freq: 220, slideTo: 30, dur: 0.9, type: 'sawtooth', gain: 0.16 });
			chord(g, [262, 330, 392, 523], 0.09);
		},
		disco: (g) => {
			for (let i = 0; i < 12; i++) {
				tone(g, { freq: 120, slideTo: 45, at: i * 0.24, dur: 0.16, gain: 0.5 });
				noise(g, { freq: 8000, at: i * 0.24 + 0.12, dur: 0.05, gain: 0.18 });
			}
		},
		hop: (g) => {
			for (let i = 0; i < 4; i++)
				tone(g, { freq: 180, slideTo: 520, at: i * 0.42, dur: 0.22, gain: 0.25 });
		},
		spin: (g) => noise(g, { freq: 500, sweepTo: 1800, dur: 1.6, gain: 0.3, attack: 0.4 }),
		flurry: (g) => noise(g, { freq: 600, sweepTo: 250, dur: 2.2, gain: 0.5, attack: 0.5 }),
		blink: (g) => chord(g, [660, 880, 660, 880, 1320], 0.12, 0.14),
		choir: (g) => {
			for (const [i, f] of [262, 338, 379, 541].entries())
				tone(g, {
					freq: f,
					slideTo: f * 0.96,
					at: i * 0.07,
					dur: 1.9,
					type: 'triangle',
					gain: 0.14,
				});
		},
	};

	return {
		/** Match, flame, and a small chord when a house lights up */
		light: () =>
			audio.play((g) => {
				noise(g, { freq: 3200, sweepTo: 1400, dur: 0.35, gain: 0.25 });
				chord(g, [392, 494, 587, 784], 0.08);
			}),
		/** Somebody else lit a house */
		visitor: () => audio.play((g) => chord(g, [587, 784], 0.1, 0.16)),
		/** A shake: the snow swishes, the choir screams (once per breath) */
		rattle: () =>
			audio.play((g) => {
				if (g.ctx.currentTime < quietUntil) return;
				quietUntil = g.ctx.currentTime + 1.5;
				noise(g, { freq: 1800, sweepTo: 700, dur: 0.5, gain: 0.22 });
				scream(g);
			}),
		gag: (effect: Effect) => {
			const cue = effects[effect];
			audio.play(cue ?? ((g) => chord(g, [523, 415], 0.13, 0.18)));
		},
		boom: () =>
			audio.play((g) => {
				tone(g, { freq: 110, slideTo: 38, dur: 0.6, gain: 0.35 });
				noise(g, { freq: 5000, sweepTo: 1500, at: 0.12, dur: 0.9, gain: 0.12 });
			}),
		/** An egg goes into the basket */
		egg: () => audio.play((g) => chord(g, [523, 659, 784, 1047, 1319], 0.06, 0.16)),
		/** Everything slides to the ceiling */
		tumble: () =>
			audio.play((g) => {
				noise(g, { freq: 900, sweepTo: 200, dur: 1.1, gain: 0.3, attack: 0.2 });
				for (let i = 0; i < 6; i++)
					tone(g, { freq: 900 - i * 90, slideTo: 300, at: i * 0.11, dur: 0.1, gain: 0.1 });
			}),
		finale() {
			music.celebrate();
			audio.play((g) => chord(g, [262, 330, 392, 523, 659, 784, 1047], 0.07, 0.2));
		},
	};
}
