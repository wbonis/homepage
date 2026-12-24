// The texts and buttons of the eras.
import { clamp01, ERAS, type EraView, layout } from './timeline.ts';
import { createScroller } from './scroller.ts';
import { createVideotex } from './videotex.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
	document.getElementById(id) as T;

const setText = (el: HTMLElement, text: string) => {
	if (el.textContent !== text) el.textContent = text;
};

interface Cue {
	el: HTMLElement;
	from: number;
	to: number;
}

function readCues(section: HTMLElement): Cue[] {
	return Array.from(section.querySelectorAll<HTMLElement>('[data-cue]')).map((el) => {
		const [from, to] = (el.dataset.cue ?? '0,1').split(',').map(Number);
		return { el, from, to };
	});
}

/** A photo in 1997 arrives in strips: how much of it is still missing, in percent */
const webmaster = (progress: number) =>
	100 - Math.floor(clamp01((progress - 0.02) / 0.22) * 12) * (100 / 12);

export function createUi(calm: boolean) {
	const sections = Array.from(document.querySelectorAll<HTMLElement>('.era'));
	const cues = sections.map(readCues);
	const videotex = createVideotex($<HTMLCanvasElement>('videotex'));
	const scroller = createScroller($<HTMLCanvasElement>('scroller'));
	// missing in a build without the photos (photos.ts)
	const photo = document.getElementById('webmaster');
	let hideNote = 0;

	return {
		/** The sections get the heights that the canvas works with. */
		resize(vh: number) {
			const { tops, total } = layout(vh);
			sections.forEach((el, i) => {
				el.style.height = `${(tops[i + 1] ?? total) - tops[i]}px`;
			});
		},
		update(views: readonly EraView[], seconds: number) {
			for (const { era, progress } of views) {
				for (const { el, from, to } of cues[era])
					el.classList.toggle('on', progress >= from && progress < to);
				const { id } = ERAS[era];
				if (id === 'web')
					photo?.style.setProperty('clip-path', `inset(0 0 ${webmaster(progress)}% 0)`);
				if (id === 'btx') videotex.draw(seconds, calm);
				if (id === 'demo') scroller.draw(seconds, calm);
				if (id === 'web')
					setText(
						$('counter'),
						String(1997 + Math.floor(clamp01(progress) * 412)).padStart(7, '0'),
					);
				if (id === 'flash') {
					// it always hung at 99
					const percent = Math.min(99, Math.floor(clamp01((progress + 0.25) / 0.45) * 100));
					setText($('percent'), String(progress > 0.27 ? 100 : percent));
					$('bar').style.width = `${percent}%`;
				}
			}
		},
		note(text: string) {
			const el = $('note');
			setText(el, text);
			el.classList.add('on');
			clearTimeout(hideNote);
			hideNote = window.setTimeout(() => el.classList.remove('on'), 3200);
		},
		sound(on: boolean) {
			$('sound').setAttribute('aria-pressed', String(on));
			$('sound').setAttribute('aria-label', on ? 'Ton ausschalten' : 'Ton einschalten');
		},
	};
}
