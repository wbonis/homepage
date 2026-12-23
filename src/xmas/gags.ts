// One gag per house: a line, a little actor (emoji) with a motion, and an effect in the globe.

export type Motion = 'pop' | 'walk' | 'orbit' | 'rain';
export type Effect =
	| 'none'
	| 'smoke'
	| 'blackout'
	| 'disco'
	| 'hop'
	| 'spin'
	| 'flurry'
	| 'blink'
	| 'choir';

/** Something somebody says, with a little actor */
export interface Line {
	text: string;
	actor: string;
	motion: Motion;
}
export interface Gag extends Line {
	effect: Effect;
}

const gag = (actor: string, motion: Motion, effect: Effect, text: string): Gag => ({
	actor,
	motion,
	effect,
	text,
});

export const GAGS: readonly Gag[] = [
	gag('🥾', 'pop', 'smoke', 'Hust. Hust. Da steckt noch jemand im Kamin.'),
	gag('⛄', 'walk', 'none', 'Der Schneemann fragt nach dem WLAN-Passwort. Er bleibt nur bis März.'),
	gag('🦌', 'walk', 'none', 'Rentier in zweiter Reihe geparkt. Macht 23 Euro, zahlbar in Möhren.'),
	gag('🔌', 'pop', 'blackout', 'Haben Sie das Dorf schon mal aus- und wieder eingeschaltet?'),
	gag(
		'🐈',
		'pop',
		'none',
		'Die Katze hat den Baum umgeworfen. Der Baum hat angefangen, sagt die Katze.',
	),
	gag('🪩', 'orbit', 'disco', 'Oma hat die großen Boxen gefunden.'),
	gag('🪿', 'walk', 'none', 'Die Gans hat das Menü geändert. Es gibt jetzt Kartoffelsalat.'),
	gag(
		'🧝',
		'pop',
		'none',
		'Betriebsversammlung der Wichtel: Der 24. kam auch dieses Jahr völlig überraschend.',
	),
	gag('🍪', 'rain', 'none', 'Diese Kekse brauchen keine Zustimmung.'),
	gag('🧦', 'rain', 'none', 'Zum 14. Mal in Folge: Socken.'),
	gag('🎄', 'pop', 'spin', 'Der Baum steht mit der schönen Seite zur Wand. Moment.'),
	gag('🧀', 'pop', 'smoke', 'Raclette seit 17 Uhr. Das erste Pfännchen ist gleich so weit.'),
	gag('🔧', 'pop', 'none', 'Aufbauzeit laut Anleitung: 5 Minuten. Das war gestern.'),
	gag('🐧', 'walk', 'none', 'Falscher Pol. Er fragt, ob er trotzdem bleiben darf.'),
	gag('🎶', 'pop', 'choir', 'Der Chor übt noch. Seit 1987.'),
	gag('🛸', 'orbit', 'none', 'Kein Stern. Aber sie haben Plätzchen dabei.'),
	gag('🛏️', 'pop', 'flurry', 'Frau Holle hat die Familienpackung genommen.'),
	gag('🔋', 'pop', 'blink', 'Batterien nicht enthalten.'),
	gag('🐕', 'walk', 'none', 'Der Hund hat schon ausgepackt. Alles. Auch deins.'),
	gag('🎅', 'pop', 'smoke', 'In 30 Metern bitte in den Schornstein abbiegen.'),
	gag('🍷', 'pop', 'hop', 'Nur einen, hat Opa gesagt. Jetzt hüpft das Haus.'),
	gag(
		'💡',
		'orbit',
		'blink',
		'Der Nachbar hat mehr Lichterketten. Das lassen wir so nicht stehen.',
	),
	gag('🎲', 'pop', 'hop', 'Haus Nummer 23. Hier wohnt der Zufall. Er war es nicht.'),
];

const line = (actor: string, text: string): Line => ({ actor, motion: 'pop', text });

/** Things that are not houses answer too. */
export const ASIDES = {
	starDark: line('⭐', 'Noch nicht. Der Stern wartet auf 23 Lichter.'),
	star: line('⭐', 'Danke der Nachfrage, dem Stern geht es blendend.'),
	snowman: line('⛄', 'Er schmilzt nicht. Er hat bis März Homeoffice.'),
	tree: line('🎄', 'Nordmanntanne, handgedreht. Nadelt nur, wenn keiner guckt.'),
	base: line('🪵', 'Echtes Holz. Also echt gerechnetes.'),
} as const satisfies Record<string, Line>;

/** What the village shouts when somebody turns it over */
export const TUMBLES: readonly string[] = [
	'„Die Suppe! DIE SUPPE!“',
	'„Haltet die Oma fest!“',
	'„Ich hatte gerade gefegt.“',
	'„Neue Hausordnung: Möbel festschrauben.“',
	'„Wer war das? Schon wieder du?“',
];
