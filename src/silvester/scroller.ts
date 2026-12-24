// The text of the demo era: one line that runs through on a sine wave, as every demo had it.
const TEXT =
	'+++ 1992 +++ GRÜSSE GEHEN RAUS AN ALLE FREUNDE +++ AN JULIA +++ AN DIE NACHBARN (SORRY) +++ ' +
	'UND AN ALLE DIE IHRE DISKETTEN NIE ZURÜCKGEGEBEN HABEN +++ CODE: WIM +++ GRAFIK: AUCH WIM +++ ' +
	'SCROLLT WEITER, ES GIBT NOCH FARBEN DIE IHR NICHT KENNT +++      ';
const H = 64;
const LETTER = 30;

export function createScroller(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d')!;
	const strip = document.createElement('canvas');

	function prepare() {
		const s = strip.getContext('2d')!;
		const font = `900 ${LETTER}px 'Arial Black', Impact, system-ui, sans-serif`;
		s.font = font;
		strip.width = Math.ceil(s.measureText(TEXT).width);
		strip.height = LETTER + 8;
		s.font = font;
		s.textBaseline = 'middle';
		const metal = s.createLinearGradient(0, 4, 0, LETTER + 4);
		for (const [at, color] of [
			[0, '#fff'],
			[0.45, '#5ad1ff'],
			[0.5, '#0a2a8a'],
			[0.55, '#ffcf5a'],
			[1, '#ff3d7f'],
		] as const)
			metal.addColorStop(at, color);
		s.fillStyle = metal;
		s.fillText(TEXT, 0, strip.height / 2 + 1);
	}

	return {
		draw(time: number, calm: boolean) {
			if (!strip.height || strip.height === 150) prepare();
			const ratio = canvas.clientWidth / Math.max(1, canvas.clientHeight);
			const width = Math.max(1, Math.round(H * ratio * 1.6));
			if (canvas.width !== width) canvas.width = width;
			if (canvas.height !== H * 1.6) canvas.height = H * 1.6;
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			const offset = time * 74;
			const wave = calm ? 0 : 15;
			for (let x = 0; x < canvas.width; x += 2) {
				const from = (x + offset) % strip.width;
				const y = canvas.height / 2 - strip.height / 2 + Math.sin(x * 0.045 + time * 3.2) * wave;
				ctx.drawImage(strip, from, 0, 2, strip.height, x, Math.round(y), 2, strip.height);
			}
		},
	};
}
