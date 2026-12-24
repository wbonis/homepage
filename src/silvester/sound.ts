// Everything that is not the melody: rockets as each era could play them, the modem, the hush.
import { type Audio, type Graph, noise, tone } from '../greetings/audio.ts';
import { type EraId, ERAS } from './timeline.ts';

type Boom = (g: Graph, power: number) => void;

const blips: Boom = (g) => [880, 660, 440].forEach((freq, i) => beep(g, freq, i * 0.06));
const crackle: Boom = (g) => {
	noise(g, { freq: 900, sweepTo: 200, dur: 0.35, gain: 0.25 });
	beep(g, 220, 0);
};
const BOOMS: Record<EraId, Boom> = {
	btx: blips,
	demo: (g) => {
		[1318, 1047, 784, 523, 392].forEach((freq, i) => beep(g, freq, i * 0.04));
		noise(g, { freq: 1200, sweepTo: 300, dur: 0.25, gain: 0.12 });
	},
	web: crackle,
	poly: crackle,
	flash: (g) => {
		noise(g, { freq: 700, sweepTo: 90, dur: 0.6, gain: 0.35 });
		tone(g, { freq: 1200, slideTo: 200, dur: 0.3, gain: 0.05 });
	},
	photo: thunder,
	flat: (g) => tone(g, { freq: 520, slideTo: 940, dur: 0.12, gain: 0.16 }),
	// somebody holds the phone out of the window
	call: (g) => noise(g, { freq: 700, sweepTo: 400, dur: 0.3, gain: 0.3 }),
	real: thunder,
	light: thunder,
	fly: thunder,
};

function beep(g: Graph, freq: number, at: number) {
	tone(g, { freq, at, dur: 0.06, type: 'square', gain: 0.05 });
}

/** A real one, far over the river: thump, crackle, and the echo from the houses */
function thunder(g: Graph, power: number) {
	const late = 0.12 + Math.random() * 0.15;
	tone(g, { at: late, freq: 78, slideTo: 28, dur: 0.9, gain: 0.55 * power });
	noise(g, { at: late, freq: 240, sweepTo: 60, dur: 0.8, gain: 0.5 * power });
	noise(g, { at: late + 0.42, freq: 160, sweepTo: 60, dur: 1.2, gain: 0.16 * power, attack: 0.05 });
	for (let i = 0; i < 12; i++) {
		const at = late + 0.6 + Math.random() * 1.1;
		noise(g, { at, freq: 3500 + Math.random() * 3000, dur: 0.03, gain: 0.05 });
	}
}

/** Dial, answer tone, and the two boxes shouting at each other */
function modem(g: Graph) {
	[941, 697, 852, 770, 941, 697].forEach((low, i) => {
		tone(g, { at: i * 0.11, freq: low, dur: 0.08, gain: 0.07 });
		tone(g, { at: i * 0.11, freq: 1209 + (i % 3) * 130, dur: 0.08, gain: 0.07 });
	});
	tone(g, { at: 0.9, freq: 2100, dur: 0.7, gain: 0.06 });
	[1200, 2250, 1650, 1850].forEach((freq, i) =>
		tone(g, { at: 1.5 + i * 0.16, freq, dur: 0.15, type: 'square', gain: 0.03 }),
	);
	noise(g, { at: 2.1, freq: 1700, dur: 0.9, gain: 0.16 });
	noise(g, { at: 2.4, freq: 2900, dur: 0.7, gain: 0.12 });
}

export function createSound(audio: Audio) {
	return {
		boom: (era: number, power: number) =>
			audio.play((g) => BOOMS[ERAS[era].id](g, Math.min(1, power))),
		climb: (era: number) =>
			audio.play((g) => {
				if (era === 0) tone(g, { freq: 200, slideTo: 1600, dur: 0.7, type: 'square', gain: 0.03 });
				else if (era !== 3)
					noise(g, { freq: 900, sweepTo: 3400, dur: 0.95, gain: 0.05, attack: 0.3 });
			}),
		modem: () => audio.play(modem),
		/** Somebody enters the video call */
		join: () =>
			audio.play((g) => {
				tone(g, { freq: 587, dur: 0.25, gain: 0.14 });
				tone(g, { freq: 880, at: 0.14, dur: 0.4, gain: 0.14 });
			}),
		click: () => audio.play((g) => tone(g, { freq: 660, slideTo: 880, dur: 0.09, gain: 0.12 })),
		/** All sparks in one spot: a breath in */
		hush: () =>
			audio.play((g) => {
				noise(g, { freq: 300, sweepTo: 2400, dur: 1.6, gain: 0.12, attack: 1.4 });
				tone(g, { freq: 55, slideTo: 110, dur: 1.7, gain: 0.12 });
			}),
		burst: () =>
			audio.play((g) => {
				thunder(g, 1);
				tone(g, { freq: 60, slideTo: 22, dur: 2.6, gain: 0.7 });
				noise(g, { freq: 1800, sweepTo: 90, dur: 2.8, gain: 0.5 });
				for (let i = 0; i < 40; i++) {
					const at = 0.5 + Math.random() * 2.8;
					noise(g, { at, freq: 3000 + Math.random() * 5000, dur: 0.04, gain: 0.07 });
				}
			}),
	};
}
export type Sound = ReturnType<typeof createSound>;
