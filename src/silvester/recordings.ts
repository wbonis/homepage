// Real players for the end: an orchestra for the finale and a dance song for the flight
// (musik/README.md). Loaded shortly before they are needed; if one is missing, its section stays
// without music.
import type { Graph } from '../greetings/audio.ts';
import auld from './musik/silvester-auld.mp3?url';
import cannons from './musik/silvester-cannons.mp3?url';
import roller from './musik/silvester-roller.mp3?url';

const FILES = { auld, cannons, roller } as const;
type File = keyof typeof FILES;

/** Bars of "Roller Fever" in seconds: after the last chorus it goes on with the first verse. */
const BAR = 240 / 130;
const ROLLER_LOOP = [4 * BAR, 73 * BAR] as const;

export type Take = 'auld' | 'morning' | 'flight' | 'cannons';
interface Part {
	file: File;
	gain: number;
	/** goes round between these seconds, for good */
	loop?: readonly [number, number];
	/** low pass in Hz, from -> to: the party behind a door, and the door opening */
	door?: readonly [number, number];
	/** without a loop: seconds of silence, and what follows */
	rest?: number;
	next?: Take;
}
const TAKES: Readonly<Record<Take, Part>> = {
	auld: { file: 'auld', gain: 0.85, rest: 2, next: 'auld' },
	morning: { file: 'roller', gain: 0.8, loop: ROLLER_LOOP, door: [320, 320] },
	flight: { file: 'roller', gain: 0.95, loop: ROLLER_LOOP, door: [320, 19000] },
	cannons: { file: 'cannons', gain: 1.2, rest: 4, next: 'flight' },
};
const FADE = 0.35;

export function createRecordings() {
	const bytes = new Map<File, Promise<ArrayBuffer>>();
	const ready = new Map<File, AudioBuffer | 'decoding' | 'failed'>();
	let wanted: Take | null = null;
	let playing: { src: AudioBufferSourceNode; env: GainNode } | null = null;
	/** the take to start as soon as it is decoded, not before this audio time */
	let due: { take: Take; at: number } | null = null;

	function load() {
		if (bytes.size) return;
		for (const [file, url] of Object.entries(FILES) as [File, string][]) {
			const answer = fetch(url).then((r) => {
				if (!r.ok) throw new Error(`${url}: ${r.status}`);
				return r.arrayBuffer();
			});
			answer.catch(() => ready.set(file, 'failed'));
			bytes.set(file, answer);
		}
	}

	function decode(g: Graph) {
		for (const [file, answer] of bytes) {
			if (ready.has(file)) continue;
			ready.set(file, 'decoding');
			answer
				.then((data) => g.ctx.decodeAudioData(data))
				.then((buffer) => ready.set(file, buffer))
				.catch(() => ready.set(file, 'failed'));
		}
	}

	function stop(g: Graph) {
		if (!playing) return;
		playing.src.onended = null;
		playing.env.gain.setTargetAtTime(0, g.ctx.currentTime, FADE / 2);
		playing.src.stop(g.ctx.currentTime + FADE * 4);
		playing = null;
	}

	function start(g: Graph, { gain, loop, door, rest = 0, next }: Part, buffer: AudioBuffer) {
		const src = g.ctx.createBufferSource();
		const env = g.ctx.createGain();
		src.buffer = buffer;
		env.gain.value = gain;
		env.connect(g.record);
		if (loop) [src.loop, src.loopStart, src.loopEnd] = [true, ...loop];
		if (door) {
			const low = g.ctx.createBiquadFilter();
			low.frequency.value = door[0];
			low.frequency.setTargetAtTime(door[1], g.ctx.currentTime, 0.7);
			src.connect(low).connect(env);
		} else src.connect(env);
		src.onended = () => {
			playing = null;
			due = next ? { take: next, at: g.ctx.currentTime + rest } : null;
		};
		src.start();
		playing = { src, env };
	}

	return {
		load,
		/** Several times a second: fades over when the take changes, null = silence. */
		play(g: Graph, take: Take | null) {
			decode(g);
			if (take !== wanted) {
				stop(g);
				wanted = take;
				due = take && { take, at: 0 };
			}
			if (!due || g.ctx.currentTime < due.at) return;
			const part = TAKES[due.take];
			const buffer = ready.get(part.file);
			if (!(buffer instanceof AudioBuffer)) return;
			start(g, part, buffer);
			due = null;
		},
	};
}
