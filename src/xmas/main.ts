// /xmas/: the village in the snow globe. Wires the globe (world.ts), the shared lights
// (village.ts, polled from the server), the eggs, sound and the DOM.
import './xmas.css';
import { createAudio } from '../greetings/audio.ts';
import { wireControls } from './controls.ts';
import { ALL_EGGS, createBasket, EGGS, type Surprise } from './eggs.ts';
import { ASIDES, GAGS, type Line, TUMBLES } from './gags.ts';
import type { Vec3 } from '../greetings/mat.ts';
import { SNOWMAN, STAR_Y } from './scene.ts';
import { createShakeMeter, listenToMotion } from './shake.ts';
import { createSound } from './sound.ts';
import { $, createUi } from './ui.ts';
import { createVillage, type VillageOptions } from './village.ts';
import { createWorld, type Thing } from './world.ts';

const POLL_MS = 5000;
const canvas = $<HTMLCanvasElement>('globe');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function browserStorage(): VillageOptions['storage'] {
	try {
		return localStorage;
	} catch {
		return undefined;
	}
}

const shake = createShakeMeter();
const audio = createAudio('xmas-mute');
const village = createVillage({ storage: browserStorage() });
const basket = createBasket(browserStorage());
const ui = createUi();
const world = createWorld({
	canvas,
	shake,
	calm,
	found: basket.found,
	onFirework: () => sound.boom(),
});
const sound = createSound(audio, () => ({
	energy: shake.energy,
	upsideDown: world?.upsideDown ?? false,
}));
let shaken = village.state.mine !== null;
let busy = false;
/** Where the little actor stands right now */
let anchor: Vec3 | null = null;
let starSeen = false;
let loaded = false;
let tumbled = false;
let rough = false;
let tumbles = 0;

function render() {
	const { lit, lanterns, star } = village.state;
	world?.setVillage(lit, lanterns, star);
	ui.render(village.state, shaken, busy, basket.found.size);
}

function finale() {
	if (starSeen) return;
	starSeen = true;
	world?.focus(null);
	world?.fireworks(14);
	sound.finale();
}

function say(title: string, line: Line, at: Vec3) {
	return new Promise<void>((resolve) => {
		ui.say(title, line, () => {
			anchor = null;
			world?.focus(null);
			resolve();
		});
		anchor = at;
	});
}

function tellGag(house: number) {
	const gag = GAGS[house];
	const told = say(`Haus ${house + 1}`, gag, world?.houseAt(house) ?? [0, 0, 0]);
	world?.focus(world.houseAt(house));
	world?.play(gag.effect, house);
	sound.gag(gag.effect);
	return told;
}

async function light(wish?: number) {
	if (busy || village.state.mine !== null) return;
	busy = true;
	shaken = true;
	render();
	await village.light(wish);
	busy = false;
	render();
	sound.light();
	const { mine } = village.state;
	if (typeof mine === 'number') await tellGag(mine);
	if (village.state.star) finale();
	ui.openLetter(village.state);
}

const SURPRISES: Record<Surprise, () => void> = {
	party: () => world?.party(25),
	sled: () => ui.parade('🛷🦌🦌🦌'),
	fireworks: () => world?.fireworks(6),
	storm: () => storm(1),
	spin: () => world?.play('spin', -1),
	disco: () => {
		world?.play('disco', 9);
		world?.party(8);
		sound.gag('disco');
	},
	blackout: () => {
		world?.play('blackout', -1);
		sound.gag('blackout');
	},
};

async function takeEgg(id: number) {
	if (!basket.add(id)) return;
	world?.takeEgg(id);
	sound.egg();
	SURPRISES[EGGS[id].surprise]();
	render();
	const { full } = basket;
	await say(`Xmas-Ei ${basket.found.size} von ${EGGS.length}`, EGGS[id], EGGS[id].at);
	if (!full) return;
	ui.parade('🥚🥚🥚🐇');
	world?.party(600);
	world?.fireworks(8);
	sound.finale();
	await say('Der Osterhase', ALL_EGGS, [0, 0, 0]);
}

function onHouse(house: number) {
	const { lit, mine } = village.state;
	if (lit.has(house)) void tellGag(house);
	else if (mine === null) void light(house);
	else ui.note('Dieses Haus wartet noch auf jemanden. Schick den Link weiter.');
}

function onThing(thing: Thing) {
	if (busy || ui.letterOpen) return;
	if (thing.type === 'house') return onHouse(thing.id);
	if (thing.type === 'egg') return void takeEgg(thing.id);
	sound.gag('none');
	if (thing.type === 'star') {
		const line = village.state.star ? ASIDES.star : ASIDES.starDark;
		return void say('Der Stern', line, [0, STAR_Y, 0]);
	}
	if (thing.type === 'tree') {
		world?.play('spin', -1);
		return void say('Der Baum', ASIDES.tree, [0, 1.4, 0]);
	}
	if (thing.type === 'snowman')
		return void say('Der Schneemann', ASIDES.snowman, [SNOWMAN[0], SNOWMAN[1] + 0.4, SNOWMAN[2]]);
	void say('Der Sockel', ASIDES.base, [0, -4.6, 0]);
}

async function poll() {
	if (!document.hidden && !busy) {
		const before = village.state;
		await village.refresh();
		const now = village.state;
		render();
		if (loaded && now.lit.size > before.lit.size) {
			sound.visitor();
			ui.note('Gerade hat noch jemand Licht gemacht.');
		} else if (loaded && now.lanterns > before.lanterns) {
			sound.visitor();
			ui.note('Gerade ist eine neue Laterne aufgestiegen.');
		}
		// present for the moment the star rises: everybody sees it together
		if (now.star && now.mine !== null && !starSeen) finale();
		loaded = true;
	}
	setTimeout(poll, POLL_MS);
}

function storm(amount: number) {
	shake.kick(amount);
	sound.rattle();
	if (shaken) return;
	shaken = true;
	render();
}

/** Once per turn on the head: the villagers complain. */
function watchTumble() {
	const now = world?.upsideDown ?? false;
	if (now && !tumbled) {
		sound.tumble();
		ui.note(TUMBLES[tumbles++ % TUMBLES.length]);
		storm(0);
	}
	tumbled = now;
}

async function share() {
	const url = new URL('/xmas/', location.href).href;
	const text = 'In diesem Dorf fehlt noch dein Licht:';
	if (navigator.share) {
		await navigator.share({ title: document.title, text, url }).catch(() => undefined);
		return;
	}
	try {
		await navigator.clipboard.writeText(url);
		ui.note('Link kopiert.');
	} catch {
		ui.note(url);
	}
}

/** First tap anywhere: start sound, ask for the motion sensor (iOS shows a dialog). */
function wireFirstTap() {
	const first = () => {
		audio.unlock();
		void listenToMotion(shake);
		removeEventListener('click', first, true);
	};
	addEventListener('click', first, true);
}

function wireButtons() {
	$('light').addEventListener('click', () => void light());
	$('shake').addEventListener('click', () => storm(0.95));
	$('share').addEventListener('click', () => void share());
	$('letter-share').addEventListener('click', () => void share());
	$('read').addEventListener('click', () => ui.openLetter(village.state));
	$('letter-close').addEventListener('click', () => ui.closeLetter());
	addEventListener('keydown', (e) => {
		if (e.key === 'Escape') ui.closeLetter();
	});
	$('sound').addEventListener('click', () => {
		audio.toggle();
		ui.sound(audio.on);
	});
	ui.sound(audio.on);
}

function loop(before: number) {
	requestAnimationFrame((now) => {
		world!.frame((now - before) / 1000);
		// the motion sensor feeds the meter directly: notice when a shake begins
		if (shake.energy > 0.35 && !rough) storm(0);
		rough = shake.energy > (rough ? 0.15 : 0.35);
		watchTumble();
		if (anchor) {
			const { x, y } = world!.position(anchor);
			ui.moveActor(x, y);
		}
		loop(now);
	});
}

wireFirstTap();
wireButtons();
render();
void poll();
if (world) {
	wireControls(canvas, {
		turn: world.turn,
		release: world.release,
		zoom: world.zoomBy,
		tap: (x, y) => {
			const thing = world.tap(x, y);
			if (thing) onThing(thing);
		},
		wild: () => storm(0.06),
	});
	loop(performance.now());
} else document.body.classList.add('flat');
document.body.classList.add('ready');
