// Scroll position to eras. Every era is a section of the page; its upper edge travels up the
// screen while scrolling, and the canvas redraws the same city on both sides of that edge.

export interface Era {
	id: string;
	/** height of the section in screens */
	screens: number;
	/** how the shaders draw it (shaders.ts) */
	style: number;
	/** how much of the city stands, 0..4 */
	age: number;
}

export const ERAS = [
	{ id: 'btx', screens: 3.4, style: 0, age: 0 },
	{ id: 'demo', screens: 3.4, style: 6, age: 1 },
	{ id: 'web', screens: 4.8, style: 1, age: 1 },
	{ id: 'poly', screens: 3.4, style: 7, age: 2 },
	{ id: 'flash', screens: 3.8, style: 2, age: 2 },
	{ id: 'photo', screens: 4.4, style: 8, age: 3 },
	{ id: 'flat', screens: 3.8, style: 3, age: 3 },
	{ id: 'call', screens: 3.8, style: 9, age: 4 },
	{ id: 'real', screens: 6.4, style: 4, age: 4 },
	{ id: 'light', screens: 10.5, style: 5, age: 4 },
	{ id: 'fly', screens: 3.6, style: 10, age: 4 },
] as const satisfies readonly Era[];

export type EraId = (typeof ERAS)[number]['id'];
/** The finale, and what comes after it */
export const FINALE = ERAS.findIndex((e) => e.id === 'light');
export const FLIGHT = ERAS.length - 1;

export interface EraView {
	era: number;
	/** visible part of the screen in pixels from the top */
	from: number;
	to: number;
	/** 0 = the section fills the screen for the first time, 1 = for the last time;
	 *  below 0 while it comes in, above 1 while it leaves */
	progress: number;
}

export function layout(vh: number) {
	const tops: number[] = [];
	let total = 0;
	for (const { screens } of ERAS) {
		tops.push(total);
		total += Math.round(screens * vh);
	}
	return { tops, total };
}

export function views(scroll: number, vh: number): EraView[] {
	const { tops, total } = layout(vh);
	const y = Math.min(total - vh, Math.max(0, scroll));
	return tops.flatMap((top, era) => {
		const bottom = tops[era + 1] ?? total;
		const from = Math.max(0, top - y);
		const to = Math.min(vh, bottom - y);
		if (to <= from) return [];
		return [{ era, from, to, progress: (y - top) / (bottom - top - vh) }];
	});
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ramp = (from: number, to: number, v: number) => {
	const t = clamp01((v - from) / (to - from));
	return t * t * (3 - 2 * t);
};

/** Moments of the finale, as its progress: the shaders and the music share them. */
export const LIGHT = {
	/** the solid city is gone, only its lights are left */
	bare: 0.16,
	/** the lights leave the city */
	rise: 0.24,
	/** all of them in one spot, silence */
	hush: 0.52,
	burst: 0.6,
	/** the number stands */
	done: 0.93,
} as const;
