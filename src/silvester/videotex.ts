// The text of the first era: a page of 24 rows in the eight colors of videotex. The letters are
// drawn small and without gray, then blown up, so no pixel font is needed.
const CELL_W = 9;
const CELL_H = 15;
const ROWS = 24;

type Row = readonly [row: number, text: string, color: string, back?: string];

/** `seconds` on the page: the service charges by the minute */
function rows(cols: number, seconds: number, blink: boolean): Row[] {
	const cost = (0.23 + seconds * 0.01).toFixed(2).replace('.', ',');
	const pad = (left: string, right: string) =>
		left + ' '.repeat(Math.max(1, cols - 4 - left.length - right.length)) + right;
	const center = (text: string) => ' '.repeat(Math.max(0, (cols - text.length) >> 1)) + text;
	const sending = seconds < 5;
	return [
		[1, pad(cols < 30 ? ' SILVESTER' : ' SILVESTER-DIENST', `${cost} DM `), '#ffffff', '#0000ff'],
		[2, pad(' 31.12.1987', '*1987# '), '#ffff00'],
		[4, center('GUTEN ABEND.'), '#00ffff'],
		[5, center(sending ? 'DIE GRAFIK WIRD GESENDET.' : 'SIE SEHEN: EINE STADT.'), '#ffffff'],
		[19, center('ES WIRD GLEICH BESSER.'), '#00ff00'],
		[20, center('VERSPROCHEN.'), '#00ff00'],
		[22, center(blink ? 'NACH UNTEN SCROLLEN' : ''), '#000000', blink ? '#ffff00' : '#000000'],
		[23, center('(GAB ES DAMALS NICHT)'), '#ff00ff'],
	];
}

export function createVideotex(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	let last = '';

	function print([row, text, color, back]: Row, cols: number) {
		const y = row * CELL_H;
		if (back) {
			ctx.fillStyle = back;
			ctx.fillRect(0, y, cols * CELL_W, CELL_H);
		}
		const [w, h] = [cols * CELL_W, CELL_H];
		const under = ctx.getImageData(0, y, w, h);
		ctx.clearRect(0, y, w, h);
		ctx.fillStyle = '#fff';
		for (let i = 0; i < text.length; i++)
			ctx.fillText(text[i], (i + 0.5) * CELL_W, y + CELL_H / 2 + 1);
		const ink = ctx.getImageData(0, y, w, h);
		const [r, g, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));
		for (let i = 0; i < ink.data.length; i += 4)
			if (ink.data[i + 3] > 105) under.data.set([r, g, b, 255], i);
		ctx.putImageData(under, 0, y);
	}

	return {
		draw(seconds: number, calm: boolean) {
			const cols = canvas.clientWidth > canvas.clientHeight ? 40 : 28;
			const page = rows(cols, seconds, calm || seconds % 1.2 < 0.8);
			const key = JSON.stringify([cols, page]);
			if (key === last) return;
			last = key;
			canvas.width = cols * CELL_W;
			canvas.height = ROWS * CELL_H;
			ctx.font = `700 14px Menlo, Consolas, 'Courier New', monospace`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			for (const row of page) print(row, cols);
		},
	};
}
