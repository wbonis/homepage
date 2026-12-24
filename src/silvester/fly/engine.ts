// The sounds of the flight: a small propeller engine, chimes for the wishes, wind and bumps.
import { type Audio, type Graph, noise, tone } from '../../greetings/audio.ts';

interface Motor {
	set: (rush: number, climb: number) => void;
	stop: () => void;
}

function startMotor(g: Graph): Motor {
	const { ctx } = g;
	const out = ctx.createGain();
	const low = ctx.createBiquadFilter();
	low.frequency.value = 420;
	out.gain.value = 0;
	out.gain.setTargetAtTime(0.075, ctx.currentTime, 0.6);
	const pipes = [1, 1.012, 2.01].map((ratio, i) => {
		const osc = ctx.createOscillator();
		osc.type = i === 2 ? 'triangle' : 'sawtooth';
		osc.frequency.value = 58 * ratio;
		osc.connect(low);
		osc.start();
		return { osc, ratio };
	});
	const wind = ctx.createBufferSource();
	const breeze = ctx.createGain();
	const band = ctx.createBiquadFilter();
	[wind.buffer, wind.loop, band.type, band.frequency.value] = [g.noise, true, 'bandpass', 700];
	breeze.gain.value = 0.25;
	wind.connect(band).connect(breeze).connect(out);
	wind.start();
	low.connect(out).connect(g.master);
	return {
		set(rush, climb) {
			const t = ctx.currentTime;
			for (const { osc, ratio } of pipes)
				osc.frequency.setTargetAtTime((58 + rush * 34 + climb * 9) * ratio, t, 0.15);
			breeze.gain.setTargetAtTime(0.25 + rush * 0.9, t, 0.2);
			band.frequency.setTargetAtTime(700 + rush * 900, t, 0.2);
		},
		stop() {
			out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
			for (const node of [wind, ...pipes.map((p) => p.osc)]) node.stop(ctx.currentTime + 1.5);
		},
	};
}

export function createEngine(audio: Audio) {
	let motor: Motor | null = null;
	return {
		/** Every frame: the sound may be switched on in the middle of the flight. */
		run(rush: number, climb: number) {
			if (!motor)
				audio.play((g) => {
					motor = startMotor(g);
				});
			motor?.set(rush, climb);
		},
		stop() {
			motor?.stop();
			motor = null;
		},
		/** One step higher with every wish, in D like the song */
		wish(index: number) {
			const scale = [0, 2, 4, 7, 9];
			const freq = 293.7 * 2 ** ((scale[index % 5] + 12 * Math.floor(index / 5)) / 12);
			audio.play((g) =>
				[1, 1.5, 2].forEach((r, i) =>
					tone(g, { at: i * 0.07, freq: freq * r, dur: 0.9, gain: 0.13 }),
				),
			);
		},
		finish: () =>
			audio.play((g) => {
				[311, 392, 466, 622, 784, 932].forEach((freq, i) => {
					tone(g, { at: i * 0.1, freq, dur: 1.8, type: 'triangle', gain: 0.12 });
				});
			}),
		bump: () =>
			audio.play((g) => {
				tone(g, { freq: 140, slideTo: 60, dur: 0.25, gain: 0.35 });
				noise(g, { freq: 500, sweepTo: 160, dur: 0.2, gain: 0.2 });
			}),
		splash: () =>
			audio.play((g) => noise(g, { freq: 1500, sweepTo: 500, dur: 0.5, gain: 0.12, attack: 0.08 })),
	};
}
