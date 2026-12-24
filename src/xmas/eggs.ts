// Xmas eggs: the Easter bunny came four months early and hid seven eggs in the village. All of
// them are out of sight at first; turning, zooming and tipping the globe over brings them out.
import { groundAt } from './layout.ts';
import type { Vec3 } from '../greetings/mat.ts';
import type { Line } from './gags.ts';

export type Surprise = 'party' | 'sled' | 'fireworks' | 'storm' | 'spin' | 'disco' | 'blackout';

export interface Egg extends Line {
	at: Vec3;
	surprise: Surprise;
}

const onGround = (x: number, z: number): Vec3 => [x, groundAt(x, z) + 0.1, z];
const egg = (at: Vec3, surprise: Surprise, actor: string, text: string): Egg => ({
	at,
	surprise,
	actor,
	motion: 'pop',
	text,
});

export const EGGS: readonly Egg[] = [
	egg(
		onGround(-0.35, -1.5),
		'spin',
		'🐇',
		'Der Osterhase war hier. Vier Monate zu früh, aber hochmotiviert.',
	),
	egg([0, -5.86, 0], 'blackout', '🏷️', 'Auf dem Boden steht: „Bitte nicht auf den Kopf stellen.“'),
	egg(
		onGround(-1.35, -4.28),
		'sled',
		'🛷',
		'Achtung, Tiefflieger. Der Schlitten hat noch Sommerreifen.',
	),
	egg([-0.12, 0.72, -0.72], 'party', '🎨', 'Beim Färben ist etwas in den Schnee gekommen.'),
	egg(onGround(2.75, -3.1), 'storm', '🧹', 'Das Dorf hatte gerade fertig gefegt.'),
	egg(
		onGround(-2.75, -1.55),
		'disco',
		'🕺',
		'Nachtruhe ist ab 22 Uhr. Es ist aber erst Weihnachten.',
	),
	egg([0.05, 2.3, -0.3], 'fireworks', '🎆', 'Das war für Silvester gedacht. Egal.'),
];

export const ALL_EGGS: Line = {
	actor: '🐰',
	motion: 'pop',
	text: 'Alle 7 Xmas-Eier gefunden! Der Osterhase kündigt und macht jetzt Weihnachten.',
};

const KEY = 'xmas-eggs';
type Store = Pick<Storage, 'getItem' | 'setItem'> | undefined;

export function createBasket(storage: Store) {
	let found: ReadonlySet<number> = new Set(read(storage));
	return {
		get found() {
			return found;
		},
		get full() {
			return found.size === EGGS.length;
		},
		/** false when it was in the basket already */
		add(egg: number): boolean {
			if (found.has(egg)) return false;
			found = new Set([...found, egg]);
			try {
				storage?.setItem(KEY, [...found].join(','));
			} catch {
				// storage blocked: the basket is empty again next time
			}
			return true;
		},
	};
}

function read(storage: Store): number[] {
	try {
		const list = (storage?.getItem(KEY) ?? '').split(',').filter(Boolean).map(Number);
		return list.filter((n) => Number.isInteger(n) && n >= 0 && n < EGGS.length);
	} catch {
		return [];
	}
}
