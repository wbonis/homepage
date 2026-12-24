// What is written over the flight: the wishes, short messages, the round map, the arrow.
import type { Vec3 } from '../../greetings/mat.ts';
import type { Camera } from '../camera.ts';
import { photoUrl } from '../photos.ts';
import { $ } from '../ui.ts';
import type { Plane } from './flight.ts';
import { AVENUES, CAUSEWAYS, land, MAIN } from './land.ts';
import { RINGS } from './route.ts';

const METERS = 8;
const [WEST, NORTH, WIDE, HIGH] = [-2500, -2100, 520, 525];

function chartColor(x: number, z: number): number[] {
	if (land(x, z) < 0) return [26, 92, 122];
	return x > 350 ? [236, 205, 150] : [78, 74, 92];
}

/** The whole coast, painted once; one pixel is eight meters. */
function drawChart(): HTMLCanvasElement {
	const chart = document.createElement('canvas');
	[chart.width, chart.height] = [WIDE, HIGH];
	const ctx = chart.getContext('2d')!;
	const image = ctx.createImageData(WIDE, HIGH);
	for (let j = 0; j < HIGH; j++)
		for (let i = 0; i < WIDE; i++) {
			const color = chartColor(WEST + i * METERS, NORTH + j * METERS);
			image.data.set([...color, 255], (j * WIDE + i) * 4);
		}
	ctx.putImageData(image, 0, 0);
	ctx.strokeStyle = 'rgb(255 214 226 / 0.75)';
	ctx.lineWidth = 1.2;
	const line = (x0: number, z0: number, x1: number, z1: number) => {
		ctx.beginPath();
		ctx.moveTo((x0 - WEST) / METERS, (z0 - NORTH) / METERS);
		ctx.lineTo((x1 - WEST) / METERS, (z1 - NORTH) / METERS);
		ctx.stroke();
	};
	for (const x of AVENUES) line(x, -1850, x, 1850);
	for (const z of CAUSEWAYS) line(MAIN.shore, z, 60, z);
	for (let i = 0; i < 11; i++) line(MAIN.x - i * 120, -1780, MAIN.x - i * 120, 1780);
	for (let k = -14; k < 15; k += 2) line(-2350, MAIN.z + k * 120, MAIN.x, MAIN.z + k * 120);
	return chart;
}

/** One photo for every wish, one for all of them; empty without the photos */
function loadSnaps(): readonly (HTMLImageElement | undefined)[] {
	return Array.from({ length: RINGS.length + 1 }, (_, i) => {
		const url = photoUrl(`wish${String(i + 1).padStart(2, '0')}`);
		if (!url) return undefined;
		const img = new Image();
		img.src = url;
		img.alt = '';
		return img;
	});
}

export function createHud() {
	const snaps = loadSnaps();
	const snap = $('snap');
	const map = $<HTMLCanvasElement>('map');
	const ctx = map.getContext('2d')!;
	const chart = drawChart();
	const [count, message, arrow, hud] = ['wishes', 'message', 'arrow', 'hud'].map((id) => $(id));
	let hide = 0;
	let drop = 0;

	function drawMap(p: Plane, open: readonly number[]) {
		const size = map.width;
		const zoom = (size / 110) * 1;
		ctx.save();
		ctx.fillStyle = '#1a5c7a';
		ctx.fillRect(0, 0, size, size);
		ctx.translate(size / 2, size / 2);
		ctx.rotate(-p.yaw);
		ctx.scale(zoom, zoom);
		const [px, pz] = [(p.at[0] - WEST) / METERS, (p.at[2] - NORTH) / METERS];
		ctx.drawImage(chart, -px, -pz);
		open.forEach((i, k) => {
			const { at } = RINGS[i];
			let [x, y] = [(at[0] - p.at[0]) / METERS, (at[2] - p.at[2]) / METERS];
			const far = Math.hypot(x, y);
			// the next ring stays on the edge of the map
			if (k === 0 && far > 48) [x, y] = [(x / far) * 48, (y / far) * 48];
			ctx.fillStyle = k === 0 ? '#ffd23f' : '#ff5c9a';
			ctx.beginPath();
			ctx.arc(x, y, k === 0 ? 5 : 3, 0, Math.PI * 2);
			ctx.fill();
		});
		ctx.restore();
		ctx.fillStyle = '#fff';
		ctx.beginPath();
		const m = size / 2;
		const u = size / 40;
		ctx.moveTo(m, m - u * 2);
		ctx.lineTo(m + u * 1.3, m + u * 1.5);
		ctx.lineTo(m, m + u * 0.7);
		ctx.lineTo(m - u * 1.3, m + u * 1.5);
		ctx.fill();
	}

	/** Points to the next ring while it is outside the picture */
	function aim(cam: Camera, target: Vec3 | undefined) {
		const v = target?.map((t, i) => t - cam.eye[i]);
		if (!v) return arrow.classList.remove('on');
		const along = (a: Vec3) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
		const [x, y, z] = [along(cam.right), along(cam.up), along(cam.forward)];
		const seen =
			z > 0 && Math.abs(x) < z * cam.tan * cam.aspect * 0.92 && Math.abs(y) < z * cam.tan * 0.92;
		arrow.classList.toggle('on', !seen);
		arrow.style.transform = `rotate(${Math.atan2(x, y)}rad)`;
	}

	return {
		show(on: boolean) {
			hud.hidden = !on;
			message.classList.remove('on');
			snap.classList.remove('on');
		},
		update(p: Plane, cam: Camera, open: readonly number[]) {
			drawMap(p, open);
			aim(cam, open.length ? RINGS[open[0]].at : undefined);
			const text = `${RINGS.length - open.length} / ${RINGS.length}`;
			if (count.textContent !== text) count.textContent = text;
		},
		say(head: string, line = '', seconds = 2.6) {
			message.replaceChildren();
			for (const [tag, text] of [
				['strong', head],
				['span', line],
			]) {
				const el = document.createElement(tag);
				el.textContent = text;
				message.append(el);
			}
			message.classList.add('on');
			clearTimeout(hide);
			hide = window.setTimeout(() => message.classList.remove('on'), seconds * 1000);
		},
		/** A print falls onto the corner of the screen; `index` = wish, or their number for all */
		photo(index: number, seconds = 5) {
			const img = snaps[index];
			if (!img) return;
			snap.replaceChildren(img);
			snap.style.setProperty('--tilt', `${index % 2 ? 4 : -5}deg`);
			snap.classList.add('on');
			clearTimeout(drop);
			drop = window.setTimeout(() => snap.classList.remove('on'), seconds * 1000);
		},
	};
}
