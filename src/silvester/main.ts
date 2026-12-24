// /silvester/: one New Year's Eve, drawn better and better while you scroll. Wires scroll
// position (timeline.ts), picture (renderer.ts), rockets, sound and texts.
import './silvester.css';
import { createAudio } from '../greetings/audio.ts';
import type { Vec3 } from '../greetings/mat.ts';
import { createBursts } from './bursts.ts';
import { type Camera, cameraAt, pointAt } from './camera.ts';
import { createMusic, type Moment } from './music.ts';
import type { Flight } from './fly/silvester-flight.ts';
import { hangPhotos } from './photos.ts';
import type { Quality } from './post.ts';
import { createRenderer } from './renderer.ts';
import { createSound } from './sound.ts';
import {
	clamp01,
	type EraId,
	ERAS,
	type EraView,
	FINALE,
	FLIGHT,
	layout,
	LIGHT,
	views,
} from './timeline.ts';
import { $, createUi } from './ui.ts';

/** Rockets per second that start by themselves, per era */
const RATES: Record<EraId, number> = {
	btx: 0.14,
	demo: 0.35,
	web: 0.32,
	poly: 0.35,
	flash: 0.4,
	photo: 0.6,
	flat: 0.35,
	call: 0.6,
	real: 1.05,
	light: 0.25,
	fly: 0,
};
const SKY_Z = -30;
const TAP_SLOP = 10;

const canvas = $<HTMLCanvasElement>('night');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(screen.width, screen.height) < 600;
const audio = createAudio('silvester-mute');
const sound = createSound(audio);
const music = createMusic(audio, musicMoment);
const ui = createUi(calm);
const bursts = createBursts((r) => sound.boom(mainEra(), r.power));
const renderer = createRenderer(canvas, small ? 70_000 : 170_000);

let vh = 0;
let seen: EraView[] = [];
let cam: Camera;
/** progress of the finale, smoothed: a mouse wheel moves in steps */
let light = -1;
let time = 0;
let sway = 0;
let slow = 0;
let quality: Quality = { dpr: Math.min(devicePixelRatio || 1, 2), bloom: true, msaa: true };
let skips = 0;
let flight: Flight | null = null;
let loading = false;

/** The era that covers most of the screen */
function mainEra(): number {
	const biggest = [...seen].sort((a, b) => b.to - b.from - (a.to - a.from))[0];
	return biggest?.era ?? 0;
}

function musicMoment(): Moment {
	const { id } = ERAS[mainEra()];
	if (id === 'fly') {
		if (flight?.fulfilled) return { take: 'cannons' };
		return { take: flight?.flying ? 'flight' : 'morning' };
	}
	if (id !== 'light') return { style: id };
	if (light > LIGHT.hush - 0.1 && light < LIGHT.burst + 0.02) return null;
	return light < LIGHT.hush ? { style: 'light' } : { take: 'auld' };
}

function measure() {
	const height = canvas.clientHeight;
	if (height === vh) return;
	// keep the place in the story when the phone is turned
	const place = vh ? scrollY / layout(vh).total : 0;
	const turned = vh > 0;
	vh = height;
	ui.resize(vh);
	if (turned) scrollTo(0, place * layout(vh).total);
}

/** Sounds at the moments that are passed while scrolling down */
function passMoments(before: number, eraBefore: number) {
	const era = mainEra();
	if (ERAS[eraBefore].id === 'demo' && ERAS[era].id === 'web') sound.modem();
	if (ERAS[eraBefore].id === 'flat' && ERAS[era].id === 'call') sound.join();
	const passed = (at: number) => before < at && light >= at;
	if (passed(LIGHT.hush - 0.07)) sound.hush();
	if (passed(LIGHT.burst - 0.025)) sound.burst();
}

function autoRate(): number {
	if (light < 0.12) return RATES[ERAS[mainEra()].id];
	return light > LIGHT.done ? 0.5 : 0;
}

/** Somewhere over the city, inside the visible sky, in the finale beside the number */
function randomSpot(): Vec3 {
	const high = light > LIGHT.done ? 0.55 + Math.random() * 0.35 : 0.2 + Math.random() * 0.55;
	return pointAt(cam, (Math.random() * 2 - 1) * 0.8, high, SKY_Z);
}

function update(dt: number) {
	time += dt;
	const eraBefore = mainEra();
	seen = flight?.flying ? [{ era: FLIGHT, from: 0, to: vh, progress: 1 }] : views(scrollY, vh);
	const finale = seen.find((v) => v.era === FINALE);
	let goal = seen[0].era > FINALE ? 1 : -1;
	if (finale) goal = Math.min(1, finale.progress);
	const before = light;
	light = goal < -0.05 ? goal : light + (Math.max(goal, -0.05) - light) * (1 - Math.exp(-dt * 6));
	if (light < -0.05 && goal > -0.05) light = -0.05;
	passMoments(before, eraBefore);
	sway = calm ? 0 : Math.sin(time * 0.13);
	const { tops } = layout(vh);
	cam = cameraAt(clamp01(scrollY / tops[FINALE]), light, canvas.clientWidth / vh, sway);
	bursts.step(dt, autoRate(), mainEra(), randomSpot);
	ui.update(seen, time);
	if (seen.some((v) => v.era >= FINALE - 1)) {
		music.load();
		void loadFlight();
	}
	if (seen.at(-1)?.era === FLIGHT) flight?.step(dt, cam.aspect);
}

/** The coast city is a large chunk: it comes while the last era before the finale is read. */
async function loadFlight() {
	if (loading || !renderer) return;
	loading = true;
	const { createFlight } = await import('./fly/silvester-flight.ts');
	flight = createFlight({
		gl: renderer.gl,
		audio,
		sound,
		share: small ? 0.45 : 1,
		calm,
		onLand() {
			document.documentElement.classList.remove('flying');
			flight?.resume();
			$('fly').focus({ preventScroll: true });
		},
	});
	$<HTMLButtonElement>('fly').disabled = false;
}

/** Steady slow frames: less resolution first, then no smoothing, then no glow. */
function watchSpeed(dt: number) {
	slow = Math.max(0, slow + (dt > 0.03 ? 1 : -0.5));
	if (slow < 40) return;
	slow = 0;
	if (quality.dpr > 1.3) quality = { ...quality, dpr: 1.3 };
	else if (quality.msaa) quality = { ...quality, msaa: false };
	else if (quality.dpr > 0.9) quality = { ...quality, dpr: 0.9 };
	else quality = { ...quality, bloom: false };
}

function loop(before: number) {
	requestAnimationFrame((now) => {
		const dt = (now - before) / 1000;
		// a hidden tab is no slow computer
		if (dt < 0.5) watchSpeed(dt);
		measure();
		update(Math.min(dt, 0.05));
		const load = clamp01(time / 5);
		renderer?.draw({ views: seen, cam, bursts, time, light, load, calm, flight }, quality);
		loop(now);
	});
}

function launch(x: number, y: number) {
	if (flight?.flying) return;
	if (light > LIGHT.rise && light < LIGHT.done - 0.05) return;
	const under = seen.find((v) => y >= v.from && y < v.to)?.era ?? mainEra();
	const nx = (x / canvas.clientWidth) * 2 - 1;
	// taps on city or river count for the sky above
	const ny = Math.max(cam.horizon + 0.45, 1 - (y / vh) * 2);
	if (under === FLIGHT) return flight?.rocket();
	bursts.launch(pointAt(cam, nx, ny, SKY_Z), under, 1.1);
	sound.climb(under);
}

function wireSky() {
	let down: PointerEvent | null = null;
	addEventListener('pointerdown', (e) => {
		down = e;
	});
	addEventListener('pointerup', (e) => {
		if (!down || e.target instanceof Element === false) return;
		const moved = Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY);
		down = null;
		if (moved > TAP_SLOP || (e.target as Element).closest('button')) return;
		launch(e.clientX, e.clientY);
	});
	for (const type of ['pointerup', 'click', 'keydown'])
		addEventListener(type, () => audio.unlock());
}

async function share() {
	const url = new URL('/silvester/', location.href).href;
	if (navigator.share) {
		await navigator.share({ title: document.title, url }).catch(() => undefined);
		return;
	}
	try {
		await navigator.clipboard.writeText(url);
		ui.note('Link kopiert.');
	} catch {
		ui.note(url);
	}
}

const EXCUSES = ['Netter Versuch.', 'Das Intro ist das Beste.', 'Na gut. Scroll einfach.'];
const COOKIES = ['Danke. Sie waren lecker.', 'Es sind noch welche da.', 'Jetzt ist die Dose leer.'];

function wireButtons() {
	$('skip').addEventListener('click', () => {
		$('skipped').textContent = EXCUSES[skips++ % EXCUSES.length];
		sound.click();
	});
	let eaten = 0;
	for (const button of Array.from(document.querySelectorAll('.ok')))
		button.addEventListener('click', () => {
			$('cookie-text').textContent = COOKIES[eaten++ % COOKIES.length];
			sound.click();
			bursts.launch(randomSpot(), mainEra(), 1.1);
		});
	$('more').addEventListener('click', () => {
		sound.click();
		scrollBy({ top: vh * 0.8, behavior: calm ? 'auto' : 'smooth' });
	});
	$('fly').addEventListener('click', () => {
		if (!flight) return;
		document.documentElement.classList.add('flying');
		flight.start();
		(document.activeElement as HTMLElement | null)?.blur();
	});
	$('rocket').addEventListener('click', () => flight?.rocket());
	$('land').addEventListener('click', () => flight?.stop());
	for (const button of Array.from(document.querySelectorAll('.share')))
		button.addEventListener('click', () => void share());
	$('again').addEventListener('click', () => {
		bursts.clear();
		time = 0;
		scrollTo({ top: 0, behavior: 'instant' });
	});
	$('sound').addEventListener('click', () => {
		audio.toggle();
		ui.sound(audio.on);
	});
	ui.sound(audio.on);
}

if (!renderer) document.body.classList.add('flat-only');
hangPhotos();
wireSky();
wireButtons();
loop(performance.now());
