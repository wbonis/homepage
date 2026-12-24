// Billboards and the airship: one texture with sixteen pictures, painted at the start. Without
// its photo a billboard shows only the text.
import { photoUrl } from '../photos.ts';

const [COLS, ROWS, W, H] = [4, 4, 680, 510];

interface Sign {
	at: readonly [number, number, number];
	yaw: number;
	/** width in meters, the height is 3/4 of it */
	size: number;
	cell: number;
}
export const SIGNS: readonly Sign[] = [
	{ at: [402, 21, 400], yaw: 0.25, size: 26, cell: 0 },
	{ at: [404, 19, -470], yaw: 0.2, size: 22, cell: 5 },
	{ at: [-425, 26, 95], yaw: Math.PI, size: 34, cell: 1 },
	{ at: [-1000, 36, -14], yaw: -Math.PI / 2, size: 24, cell: 2 },
	{ at: [-1006, 34, 36], yaw: -Math.PI / 2, size: 22, cell: 6 },
	{ at: [-600, 24, 575], yaw: Math.PI / 2 + 0.3, size: 30, cell: 3 },
	{ at: [-240, 22, 1100], yaw: 0.5, size: 26, cell: 4 },
	{ at: [-690, 22, -140], yaw: Math.PI * 0.8, size: 24, cell: 7 },
	// on roofs beside the route
	{ at: [302, 26, -32], yaw: -1.04, size: 26, cell: 9 },
	{ at: [302, 23, -200], yaw: -0.64, size: 26, cell: 10 },
	{ at: [302, 23, -632], yaw: -0.35, size: 26, cell: 11 },
	{ at: [36, 54, -1000], yaw: -1.94, size: 28, cell: 12 },
	{ at: [-1605, 84, 57], yaw: -1.88, size: 22, cell: 13 },
	{ at: [36, 50, 800], yaw: 1.82, size: 28, cell: 14 },
	{ at: [302, 29, 1000], yaw: 1.86, size: 26, cell: 15 },
];
const AIRSHIP = 8;

interface Ad {
	photo?: string;
	/** which part of a tall photo is shown: 0 = top, 1 = bottom */
	focus?: number;
	head: string;
	line?: string;
	colors: readonly [string, string];
}
const ADS: readonly Ad[] = [
	{
		photo: 'flat',
		head: 'SEKT',
		line: 'Hilft nicht. Schmeckt aber.',
		colors: ['#ff5f6d', '#ffc371'],
	},
	{ photo: 'real', head: 'FROHES NEUES!', colors: ['#7b2ff7', '#f107a3'] },
	{
		photo: 'photo',
		head: 'WIM & JULIA',
		line: 'Jetzt auch in Farbe',
		colors: ['#ff0f7b', '#f89b29'],
	},
	{
		photo: 'flash',
		head: 'BALD IST 2003',
		line: 'Kalender hängt schon',
		colors: ['#0083b0', '#00b4db'],
	},
	{ photo: 'web', head: 'WEBMASTER', line: 'Antwortet seit 1997', colors: ['#134e5e', '#71b280'] },
	{
		head: 'HOTEL MODEM',
		line: 'Zimmer mit Meeresrauschen. Oder so.',
		colors: ['#fc466b', '#3f5efb'],
	},
	{
		photo: 'ad-gabi',
		head: 'FRAG GABI',
		line: 'Gabi weiß das',
		colors: ['#111', '#2b2b6b'],
	},
	{ head: 'PARKPLATZ', line: '1 Stück. Jetzt vormerken für 2028.', colors: ['#f7971e', '#e0407b'] },
	{ head: '2027', colors: ['#ff4e8b', '#ff9a3c'] },
	{
		photo: 'ad-nizza',
		head: 'BETRETEN VERBOTEN',
		line: 'Das Schild haben wir gesehen',
		colors: ['#0083b0', '#ff5f6d'],
	},
	{
		photo: 'ad-rad',
		focus: 0.58,
		head: 'RIESENRAD',
		line: 'Höhenangst inklusive',
		colors: ['#ff0f7b', '#7b2ff7'],
	},
	{
		photo: 'ad-venedig',
		head: 'VENEDIG',
		line: 'Straße gesperrt. Seit 421.',
		colors: ['#134e5e', '#f89b29'],
	},
	{
		photo: 'ad-himmel',
		head: 'ECHTER HIMMEL',
		line: 'Fast ohne Filter',
		colors: ['#7b2ff7', '#ff9a3c'],
	},
	{
		photo: 'ad-prag',
		head: 'PRAG',
		line: 'Mit Brücke. Und mit uns.',
		colors: ['#fc466b', '#3f5efb'],
	},
	{
		photo: 'ad-fels',
		focus: 0.4,
		head: 'FELS AM FLUSS',
		line: 'Gesungen hat keiner',
		colors: ['#134e5e', '#71b280'],
	},
	{
		photo: 'ad-dom',
		focus: 0.62,
		head: 'ZWEI TÜRME',
		line: 'Und zwei Leute davor',
		colors: ['#2b2b6b', '#e0407b'],
	},
];

function fit(ctx: CanvasRenderingContext2D, text: string, size: number, weight: string) {
	const font = (px: number) =>
		`${weight} ${px}px 'Avenir Next Condensed', 'Arial Narrow', Impact, sans-serif`;
	ctx.font = font(size);
	const width = ctx.measureText(text).width;
	if (width > W - 60) ctx.font = font((size * (W - 60)) / width);
}

function paint(ctx: CanvasRenderingContext2D, ad: Ad, index: number, photo?: HTMLImageElement) {
	const [x, y] = [(index % COLS) * W, Math.floor(index / COLS) * H];
	ctx.save();
	ctx.beginPath();
	ctx.rect(x, y, W, H);
	ctx.clip();
	ctx.translate(x, y);
	const back = ctx.createLinearGradient(0, 0, W, H);
	back.addColorStop(0, ad.colors[0]);
	back.addColorStop(1, ad.colors[1]);
	ctx.fillStyle = back;
	ctx.fillRect(0, 0, W, H);
	const low = photo ? H * 0.74 : 0;
	if (photo) {
		const scale = Math.max(W / photo.width, low / photo.height);
		const [w, h] = [photo.width * scale, photo.height * scale];
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, W, low);
		ctx.clip();
		ctx.drawImage(photo, (W - w) / 2, (low - h) * (ad.focus ?? 0.3), w, h);
		ctx.restore();
	}
	const middle = (low + H) / 2;
	ctx.fillStyle = '#fff';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	let headSize = photo ? 74 : 150;
	if (index === AIRSHIP) headSize = 330;
	fit(ctx, ad.head, headSize, 'italic 900');
	ctx.fillText(ad.head, W / 2, ad.line ? middle - (photo ? 20 : 40) : middle);
	if (ad.line) {
		fit(ctx, ad.line, photo ? 36 : 44, '600');
		ctx.fillText(ad.line, W / 2, middle + (photo ? 38 : 70));
	}
	ctx.restore();
}

function load(name: string): Promise<HTMLImageElement | undefined> {
	const url = photoUrl(name);
	if (!url) return Promise.resolve(undefined);
	const img = new Image();
	img.src = url;
	return img.decode().then(
		() => img,
		() => undefined,
	);
}

/** Calls back once with the texts and again when the photos are there. */
export function paintSigns(ready: (canvas: HTMLCanvasElement) => void) {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [COLS * W, ROWS * H];
	const ctx = canvas.getContext('2d')!;
	ADS.forEach((ad, i) => paint(ctx, ad, i));
	ready(canvas);
	void Promise.all(ADS.map((ad) => (ad.photo ? load(ad.photo) : undefined))).then((photos) => {
		photos.forEach((photo, i) => photo && paint(ctx, ADS[i], i, photo));
		ready(canvas);
	});
}

const uv = (cell: number, u: number, v: number) => [
	((cell % COLS) + 0.004 + u * 0.992) / COLS,
	(Math.floor(cell / COLS) + 0.004 + v * 0.992) / ROWS,
];

/** position 3, normal 3, uv 2; pictures on both sides */
export function signMesh(): Float32Array {
	const out: number[] = [];
	for (const { at, yaw, size, cell } of SIGNS)
		for (const side of [0, Math.PI]) {
			const [s, c] = [Math.sin(yaw + side), Math.cos(yaw + side)];
			for (const [u, v] of [
				[0, 1],
				[1, 1],
				[1, 0],
				[0, 1],
				[1, 0],
				[0, 0],
			]) {
				const x = (u - 0.5) * size;
				out.push(at[0] + x * c - 0.3 * s, at[1] + (0.5 - v) * size * 0.75, at[2] + x * s + 0.3 * c);
				out.push(-s, 0, c, ...uv(cell, u, v));
			}
		}
	return new Float32Array(out);
}

/** The airship around its middle, nose -z, its picture wrapped around both sides */
export function airshipMesh(): Float32Array {
	const out: number[] = [];
	const [rows, n] = [20, 24];
	const vertex = (i: number, k: number) => {
		const [a, b] = [(i / rows) * Math.PI, (k / n) * Math.PI * 2];
		const r = Math.sin(a) * 9 * (1 - 0.12 * Math.cos(a));
		const [side, up, along] = [Math.cos(b), Math.sin(b), -Math.cos(a)];
		// readable from both sides
		const u = side > 0 ? 0.5 - along * 0.55 : 0.5 + along * 0.55;
		const v = Math.min(1, Math.max(0, 0.5 - up * Math.sin(a) * 0.62));
		out.push(side * r, up * r, along * 30, side * Math.sin(a), up * Math.sin(a), along * 0.4);
		out.push(...uv(AIRSHIP, Math.min(1, Math.max(0, u)), v));
	};
	for (let i = 0; i < rows; i++)
		for (let k = 0; k < n; k++)
			for (const [p, q] of [
				[i, k],
				[i, k + 1],
				[i + 1, k + 1],
				[i, k],
				[i + 1, k + 1],
				[i + 1, k],
			])
				vertex(p, q);
	return new Float32Array(out);
}
