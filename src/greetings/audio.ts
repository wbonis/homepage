// Web Audio: built on the first tap, one master gain, the choice remembered, silent while the
// tab is hidden. tone() and noise() are the voices of every sound. Ported from
// showcase.lab.bonis.de (zfs-horoskop).

export interface Graph {
	ctx: AudioContext;
	master: GainNode;
	/** Input for music: dry plus a snowy, small hall */
	music: AudioNode;
	/** Input for finished recordings: past the limiter, which would flatten an orchestra */
	record: GainNode;
	noise: AudioBuffer;
}

const MASTER = 0.55;

/** Two seconds of decaying noise: the echo of a small hall. */
function hall(ctx: BaseAudioContext): AudioBuffer {
	const buffer = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
	for (const side of [0, 1]) {
		const data = buffer.getChannelData(side);
		for (let i = 0; i < data.length; i++)
			data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.2;
	}
	return buffer;
}

function buildGraph(ctx: AudioContext): Graph {
	const master = ctx.createGain();
	master.gain.value = 0;
	const limiter = ctx.createDynamicsCompressor();
	master.connect(limiter).connect(ctx.destination);
	const music = ctx.createGain();
	const echo = ctx.createConvolver();
	const wet = ctx.createGain();
	echo.buffer = hall(ctx);
	wet.gain.value = 0.35;
	music.connect(master);
	music.connect(echo).connect(wet).connect(master);
	const record = ctx.createGain();
	record.gain.value = 0;
	record.connect(ctx.destination);
	const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
	const data = noise.getChannelData(0);
	for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
	return { ctx, master, music, record, noise };
}

function readOn(key: string): boolean {
	try {
		return localStorage.getItem(key) !== '1';
	} catch {
		return true;
	}
}

/** `key`: where the choice of this page is remembered */
export function createAudio(key: string) {
	let graph: Graph | null = null;
	let on = readOn(key);

	function sync() {
		if (!graph) return;
		const audible = on && !document.hidden;
		for (const out of [graph.master, graph.record])
			out.gain.setTargetAtTime(audible ? MASTER : 0, graph.ctx.currentTime, 0.08);
		if (audible) void graph.ctx.resume();
		else
			setTimeout(() => {
				if (!on || document.hidden) void graph?.ctx.suspend();
			}, 400);
	}
	document.addEventListener('visibilitychange', sync);

	return {
		get on() {
			return on;
		},
		get audible() {
			return Boolean(graph) && on && !document.hidden;
		},
		/** From a tap: browsers start sound only then. */
		unlock() {
			if (!on) return;
			graph ??= buildGraph(new AudioContext());
			sync();
		},
		toggle() {
			on = !on;
			try {
				localStorage.setItem(key, on ? '0' : '1');
			} catch {
				// storage blocked: the choice is not remembered
			}
			if (on) this.unlock();
			else sync();
		},
		play(cue: (g: Graph) => void) {
			if (graph && this.audible) cue(graph);
		},
	};
}
export type Audio = ReturnType<typeof createAudio>;

export interface ToneOpts {
	freq: number;
	at?: number;
	dur: number;
	type?: OscillatorType;
	gain?: number;
	slideTo?: number;
}

export function tone(g: Graph, o: ToneOpts) {
	const osc = g.ctx.createOscillator();
	const env = g.ctx.createGain();
	const t = g.ctx.currentTime + (o.at ?? 0);
	osc.type = o.type ?? 'sine';
	osc.frequency.setValueAtTime(o.freq, t);
	if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + o.dur);
	env.gain.value = 0;
	env.gain.setValueAtTime(0.0001, t);
	env.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t + 0.005);
	env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
	osc.connect(env).connect(g.master);
	osc.start(t);
	osc.stop(t + o.dur + 0.05);
}

export interface NoiseOpts {
	at?: number;
	dur: number;
	freq: number;
	sweepTo?: number;
	gain?: number;
	attack?: number;
}

export function noise(g: Graph, o: NoiseOpts) {
	const src = g.ctx.createBufferSource();
	const filter = g.ctx.createBiquadFilter();
	const env = g.ctx.createGain();
	const t = g.ctx.currentTime + (o.at ?? 0);
	src.buffer = g.noise;
	src.loop = true;
	filter.type = 'bandpass';
	filter.frequency.setValueAtTime(o.freq, t);
	if (o.sweepTo) filter.frequency.exponentialRampToValueAtTime(o.sweepTo, t + o.dur);
	env.gain.value = 0;
	env.gain.setValueAtTime(0.0001, t);
	env.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t + (o.attack ?? 0.005));
	env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
	src.connect(filter).connect(env).connect(g.master);
	src.start(t, Math.random() * 1.5);
	src.stop(t + o.dur + 0.05);
}
