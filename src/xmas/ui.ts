// The DOM over the globe: status, buttons, gag bubble with its little actor, and Wim's letter.
import { EGGS } from './eggs.ts';
import type { Line } from './gags.ts';
import { HOUSES } from './layout.ts';
import type { VillageState } from './village.ts';

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
	const el = document.getElementById(id);
	if (!el) throw new Error(`#${id} missing`);
	return el as T;
}

function setText(el: HTMLElement, text: string) {
	if (el.textContent !== text) el.textContent = text;
}

/** Sets the class anew, so its CSS animation starts from the beginning */
function restart(el: HTMLElement, name: string) {
	el.className = '';
	void el.offsetWidth;
	el.className = name;
}

export function countText({ lit, lanterns }: VillageState): string {
	if (lit.size >= HOUSES) {
		if (!lanterns) return 'Alle 23 Häuser leuchten';
		return `Alle 23 Häuser leuchten, ${lanterns} ${lanterns === 1 ? 'Laterne' : 'Laternen'} am Himmel`;
	}
	if (!lit.size) return 'Noch ist alles dunkel';
	return `${lit.size} von ${HOUSES} Häusern ${lit.size === 1 ? 'leuchtet' : 'leuchten'}`;
}

export function hintText(state: VillageState, shaken: boolean): string {
	const { lit, mine, star } = state;
	if (mine === null) {
		if (!shaken) return 'Schüttel mich. Oder stell mich auf den Kopf.';
		return star ? 'Schick eine Laterne los.' : 'Tipp auf ein dunkles Haus und mach Licht.';
	}
	if (!state.shared) return 'Keine Verbindung: Dein Licht leuchtet gerade nur bei dir.';
	if (star) return 'Hinter jedem Fenster ist etwas los. Tipp auf die Häuser.';
	const left = HOUSES - lit.size;
	const rest = left === 1 ? 'Noch ein Licht' : `Noch ${left} Lichter`;
	return `${rest}, dann geht der Stern auf. Solange: Tipp auf die hellen Häuser.`;
}

export function createUi() {
	const bubble = $('bubble');
	const letter = $('letter');
	let hideBubble = 0;
	let finished: (() => void) | null = null;

	return {
		render(state: VillageState, shaken: boolean, busy: boolean, eggs: number) {
			$('eggs').hidden = state.mine === null && !eggs;
			setText($('eggs'), `Xmas-Eier: ${eggs} von ${EGGS.length}`);
			setText($('count'), countText(state));
			setText($('hint'), hintText(state, shaken));
			const light = $<HTMLButtonElement>('light');
			light.hidden = state.mine !== null;
			light.disabled = busy;
			setText(light, state.star ? 'Laterne steigen lassen' : 'Licht anzünden');
			$('share').hidden = state.mine === null;
			$('read').hidden = state.mine === null;
		},
		/** Shows a line; a line that is still up counts as finished. */
		say(title: string, line: Line, done: () => void) {
			clearTimeout(hideBubble);
			finished?.();
			finished = done;
			setText($('bubble-house'), title);
			setText($('bubble-text'), line.text);
			const actor = $('actor');
			setText(actor, line.motion === 'rain' ? line.actor.repeat(3) : line.actor);
			restart(actor, `actor-${line.motion}`);
			bubble.classList.add('on');
			hideBubble = window.setTimeout(() => {
				bubble.classList.remove('on');
				actor.className = '';
				finished = null;
				done();
			}, 5200);
		},
		/** Something runs across the whole screen */
		parade(who: string) {
			setText($('parade'), who);
			restart($('parade'), 'on');
		},
		moveActor(x: number, y: number) {
			$('stage').style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
		},
		note(text: string) {
			const el = $('note');
			setText(el, text);
			restart(el, 'on');
		},
		openLetter(state: VillageState) {
			const { mine, star } = state;
			const place = typeof mine === 'number' ? `In Haus ${mine + 1} brennt jetzt dein Licht.` : '';
			setText($('letter-house'), mine === 'lantern' ? 'Deine Laterne fliegt.' : place);
			$('letter-star').hidden = !star;
			letter.classList.add('on');
			letter.inert = false;
			$('letter-close').focus({ preventScroll: true });
		},
		closeLetter() {
			letter.classList.remove('on');
			letter.inert = true;
		},
		get letterOpen() {
			return letter.classList.contains('on');
		},
		sound(on: boolean) {
			$('sound').setAttribute('aria-pressed', String(on));
			$('sound').setAttribute('aria-label', on ? 'Ton ausschalten' : 'Ton einschalten');
		},
	};
}
