// Sounds of the machine, and the orchestra that takes over the marble's tune.
import { createAudio, noise, tone, type Graph } from '../../greetings/audio.ts';
import auld from '../../silvester/musik/silvester-auld.mp3?url';
import roller from '../../silvester/musik/silvester-roller.mp3?url';

export function createSound() {
	const audio = createAudio('silvester-mute');
	const files = new Map<string, Promise<ArrayBuffer>>();
	const load = (url: string) => {
		const answer = files.get(url) ?? fetch(url).then((r) => r.arrayBuffer());
		files.set(url, answer);
		return answer;
	};
	let rolling: { gain: GainNode; filter: BiquadFilterNode } | undefined;
	let songs = 0;

	function roll(g: Graph) {
		const src = g.ctx.createBufferSource();
		src.buffer = g.noise;
		src.loop = true;
		const filter = g.ctx.createBiquadFilter();
		filter.type = 'bandpass';
		filter.Q.value = 1.4;
		const gain = g.ctx.createGain();
		gain.gain.value = 0;
		src.connect(filter).connect(gain).connect(g.master);
		src.start();
		return { gain, filter };
	}

	async function song(url: string, gain: number, next?: () => void) {
		const mine = ++songs;
		const bytes = await load(url).catch(() => undefined);
		if (!bytes || mine !== songs) return;
		audio.play((g) => {
			void g.ctx.decodeAudioData(bytes.slice(0)).then((buffer) => {
				if (mine !== songs) return;
				const src = g.ctx.createBufferSource();
				const level = g.ctx.createGain();
				level.gain.value = gain;
				src.buffer = buffer;
				src.connect(level).connect(g.record);
				src.onended = () => mine === songs && next?.();
				src.start();
			});
		});
	}

	return {
		audio,
		load: () => [auld, roller].forEach((url) => void load(url).catch(() => undefined)),
		/** 0 = lies still */
		roll(speed: number) {
			audio.play((g) => {
				rolling ??= roll(g);
				const t = g.ctx.currentTime;
				rolling.gain.gain.setTargetAtTime(Math.min(0.5, speed * 0.05), t, 0.06);
				rolling.filter.frequency.setTargetAtTime(160 + speed * 85, t, 0.06);
			});
		},
		pop() {
			audio.play((g) => {
				tone(g, { freq: 190, slideTo: 900, dur: 0.09, gain: 0.9, type: 'triangle' });
				noise(g, { dur: 0.06, freq: 1800, gain: 1.1 });
				noise(g, { at: 0.05, dur: 1.6, freq: 6500, gain: 0.28 });
			});
		},
		click(i: number) {
			audio.play((g) => {
				const freq = 900 + ((i * 137) % 300) + i * 9;
				tone(g, { freq, slideTo: freq * 0.6, dur: 0.05, gain: 0.32, type: 'triangle' });
				noise(g, { dur: 0.03, freq: 2600, gain: 0.4 });
			});
		},
		chime(freq: number) {
			audio.play((g) => {
				for (const [times, gain, dur] of [
					[1, 0.5, 2.4],
					[2, 0.2, 1.6],
					[2.76, 0.14, 0.9],
					[5.4, 0.07, 0.45],
				])
					tone(g, { freq: freq * 2 * times, gain, dur });
			});
		},
		cannon() {
			audio.play((g) => {
				tone(g, { freq: 120, slideTo: 24, dur: 1.5, gain: 1.4 });
				noise(g, { dur: 0.35, freq: 900, gain: 1.6 });
				noise(g, { at: 0.05, dur: 1.8, freq: 240, gain: 1 });
				tone(g, { at: 0.2, freq: 700, slideTo: 1700, dur: 1.6, gain: 0.07 });
				tone(g, { at: 1.8, freq: 1700, slideTo: 500, dur: 1.8, gain: 0.07 });
			});
		},
		ratchet() {
			audio.play((g) => {
				for (let i = 0; i < 12; i++)
					noise(g, { at: 0.25 + i * 0.12, dur: 0.035, freq: 1500 + (i % 2) * 500, gain: 0.55 });
			});
		},
		turbo() {
			audio.play((g) => {
				tone(g, { freq: 180, slideTo: 1300, dur: 0.55, gain: 0.3, type: 'sawtooth' });
				noise(g, { dur: 1.1, freq: 500, sweepTo: 3200, gain: 0.8, attack: 0.15 });
			});
		},
		strike() {
			audio.play((g) => {
				tone(g, { freq: 150, slideTo: 50, dur: 0.35, gain: 1 });
				for (let i = 0; i < 24; i++) {
					const at = Math.random() ** 1.6 * 1.1;
					tone(g, {
						at,
						freq: 1500 + Math.random() * 2600,
						dur: 0.12 + Math.random() * 0.25,
						gain: 0.12,
					});
					noise(g, { at, dur: 0.06, freq: 3000 + Math.random() * 3000, gain: 0.35 });
				}
			});
		},
		/** The seconds before the crash; the last three are higher */
		count(left: number) {
			audio.play((g) => {
				const freq = left <= 3 ? 880 : 440;
				tone(g, { freq, dur: 0.3, gain: 0.4, type: 'triangle' });
				tone(g, { freq: freq * 2, dur: 0.16, gain: 0.12 });
				noise(g, { dur: 1.05, freq: 5200, gain: 0.1, attack: 0.1 });
			});
		},
		throwBall: () =>
			audio.play((g) =>
				noise(g, { dur: 0.28, freq: 700, sweepTo: 2200, gain: 0.45, attack: 0.03 }),
			),
		swing: () => audio.play((g) => noise(g, { dur: 1.8, freq: 420, gain: 0.7 })),
		crash() {
			audio.play((g) => {
				tone(g, { freq: 90, slideTo: 28, dur: 1.3, gain: 1.2 });
				noise(g, { dur: 0.5, freq: 500, gain: 1.3 });
				for (let i = 0; i < 26; i++)
					noise(g, {
						at: 0.08 + Math.random() ** 0.7 * 1.7,
						dur: 0.07,
						freq: 700 + Math.random() * 1700,
						gain: 0.5 * Math.random(),
					});
			});
		},
		bang() {
			audio.play((g) => {
				tone(g, { at: 0.15, freq: 80, slideTo: 32, dur: 0.7, gain: 0.3 });
				noise(g, { at: 0.15, dur: 0.8, freq: 380, gain: 0.26 });
				if (Math.random() < 0.4) noise(g, { at: 0.7, dur: 1.1, freq: 5200, gain: 0.07 });
			});
		},
		/** The orchestra goes on where the marble stopped; after it, the party song, round and round */
		orchestra() {
			const party = () => void song(roller, 0.75, party);
			void song(auld, 0.95, party);
		},
	};
}
export type Sound = ReturnType<typeof createSound>;
