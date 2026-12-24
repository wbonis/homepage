// The elves' rehearsal: plays the arranged tunes with the choir (choir.ts). Notes are booked a
// little ahead on the audio clock. Shaking throws everybody off; upside down they sing slow and
// deep. Before the star rises they are awful, after it they suddenly get it right.
import type { Audio, Graph } from '../greetings/audio.ts';
import { giggle, type Line, singBa, singDum, singHum, singLead } from './choir.ts';
import { arrange, TUNES, type Event, type Tune, type Voice } from './tunes.ts';

/** Sleigh bells: two short hisses */
function bells(g: Graph, { t, level }: Line) {
	for (const [late, loud] of [
		[0, 0.05],
		[0.07, 0.025],
	]) {
		const src = g.ctx.createBufferSource();
		const high = g.ctx.createBiquadFilter();
		const env = g.ctx.createGain();
		high.type = 'highpass';
		high.frequency.value = 7200;
		src.buffer = g.noise;
		env.gain.value = 0;
		env.gain.setValueAtTime(loud * level, t + late);
		env.gain.exponentialRampToValueAtTime(0.0001, t + late + 0.11);
		src.connect(high).connect(env).connect(g.music);
		src.start(t + late, Math.random());
		src.stop(t + late + 0.15);
	}
}

const VOICES: Record<Voice, (g: Graph, line: Line) => void> = {
	lead: singLead,
	dum: singDum,
	ba: singBa,
	hum: singHum,
	bells,
};

export interface Manner {
	pitch: number;
	sloppy: number;
	throat: number;
}

function playEvent(g: Graph, e: Event, t: number, beat: number, how: Manner) {
	const { sloppy, throat } = how;
	const line = { t, dur: e.beats * beat, freq: e.freq * how.pitch, level: e.level };
	VOICES[e.voice](g, { ...line, sloppy, throat });
}

const AHEAD = 0.3;
const TICK_MS = 80;

export interface Mood {
	/** 0..1 */
	energy: number;
	upsideDown: boolean;
}

export function createMusic(audio: Audio, mood: () => Mood) {
	const quiet: Tune[] = [TUNES.stille, TUNES.tannenbaum];
	const festive: Tune[] = [TUNES.jingle, TUNES.deck];
	let list = quiet;
	let round = 0;
	let song = arrange(list[0]);
	let bpm = list[0].bpm;
	let index = 0;
	/** audio time and beat of the last booked event */
	let clock = 0;
	let at = 0;

	function load(n: number, now: number) {
		const tune = list[n % list.length];
		round = n;
		song = arrange(tune);
		bpm = tune.bpm;
		index = 0;
		at = 0;
		clock = now;
	}

	function book(g: Graph) {
		const now = g.ctx.currentTime;
		// first start, or back from a hidden tab: go on from here instead of catching up
		if (clock < now) clock = now + 0.05;
		while (clock < now + AHEAD) {
			const { energy, upsideDown } = mood();
			const beat = (60 / bpm) * (upsideDown ? 1.8 : 1);
			const e = song.events[index];
			const next = e ? e.at : song.beats;
			const stumble = next > at ? Math.random() * energy * 0.45 * beat : 0;
			clock += (next - at) * beat + stumble;
			at = next;
			if (!e) {
				if (list === quiet) giggle(g, clock + 0.3, upsideDown ? 0.75 : 1);
				load(round + 1, clock + beat * 3);
				continue;
			}
			index++;
			const wobble = 1 + (Math.random() - 0.5) * energy * 0.16;
			playEvent(g, e, clock, beat, {
				pitch: wobble * (upsideDown ? 0.6 : 1),
				sloppy: list === quiet ? 1 : 0.15,
				throat: upsideDown ? 0.72 : 1,
			});
		}
	}
	setInterval(() => audio.play(book), TICK_MS);

	return {
		/** From now on the festive tunes, starting at once */
		celebrate() {
			if (list === festive) return;
			list = festive;
			audio.play((g) => load(0, g.ctx.currentTime + 0.9));
			if (!audio.audible) load(0, 0);
		},
	};
}
