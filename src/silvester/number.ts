// The new year's number as points: x and y in units of half its width, origin in the middle.
// On tall screens it stands in two lines, so it can be twice as big.
const FONT = `600 200px Futura, 'Avenir Next', 'Century Gothic', 'Trebuchet MS', system-ui, sans-serif`;

const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function numberPoints(year: string, stacked: boolean, count: number): Float32Array {
	const lines = stacked ? [year.slice(0, 2), year.slice(2)] : [year];
	const canvas = document.createElement('canvas');
	const [w, h] = [stacked ? 280 : 540, stacked ? 400 : 200];
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	ctx.font = FONT;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
	const fit = (w * 0.98) / widest;
	lines.forEach((line, i) => {
		ctx.setTransform(fit, 0, 0, fit, w / 2, (h * (i + 0.5)) / lines.length);
		ctx.fillText(line, 0, 8);
	});
	const { data } = ctx.getImageData(0, 0, w, h);
	const full = (i: number) => data[i * 4 + 3] > 128;
	const inside = Array.from({ length: w * h }, (_, i) => i).filter(full);
	// a third of the sparks draws the outline, that keeps the digits sharp
	const edge = inside.filter((i) => [1, -1, w, -w].some((d) => !full(i + d)));
	const out = new Float32Array(count * 2);
	for (let i = 0; i < count; i++) {
		const at = any(i % 3 ? inside : edge) ?? 0;
		out[i * 2] = ((at % w) + Math.random() - w / 2) / (w / 2);
		out[i * 2 + 1] = (h / 2 - Math.floor(at / w) - Math.random()) / (w / 2);
	}
	return out;
}
