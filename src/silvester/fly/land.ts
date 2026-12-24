// The coast of the flight scene: which spot is land, where streets and bridges run. Units are
// meters, x east, z south. The surface shader uses the same numbers and formulas (LAND_GLSL).
export const AVENUES = [70, 160, 250, 335];
export const ISLE = { east: 430, half: 1900, street: { from: 50, every: 100 } };
/** The grid of downtown, west of the bay */
export const MAIN = { shore: -950, x: -970, z: 10, every: 120 };
/** Street along z = 10, wide enough to fly through */
export const BOULEVARD = { z: 10, half: 30 };
export const CAUSEWAYS = [-350, 850];
/** Small islands in the bay: x, z, radius */
export const KEYS = [
	[-480, -640, 95],
	[-400, 130, 115],
	[-590, 560, 85],
	[-230, 1120, 80],
	[-690, -130, 60],
] as const;

const f = (n: number) => n.toFixed(2);
const wave = (z: number, seed: number) =>
	14 * Math.sin(z * 0.011 + seed) + 7 * Math.sin(z * 0.027 + seed * 2.3);

/** Meters to the shore: positive on land, negative in the water */
export function land(x: number, z: number): number {
	const isle = Math.min(x - wave(z, 1) * 0.6, ISLE.east + wave(z, 4) - x, ISLE.half - Math.abs(z));
	const main = MAIN.shore + wave(z, 7) - x;
	return KEYS.reduce(
		(best, [kx, kz, r]) => Math.max(best, r + wave(x + z, 3) * 0.4 - Math.hypot(x - kx, z - kz)),
		Math.max(isle, main),
	);
}

/** Height of the road on the causeways: a flat hump, high enough to fly under in the middle */
export const deck = (x: number) => {
	const t = Math.min(1, Math.max(0, (x - MAIN.shore) / (10 - MAIN.shore)));
	return 0.4 + 27 * Math.sin(t * Math.PI) ** 2;
};

export const LAND_GLSL = `
float coast(float z, float s) { return 14. * sin(z * .011 + s) + 7. * sin(z * .027 + s * 2.3); }
float land(vec2 p) {
	float l = min(min(p.x - coast(p.y, 1.) * .6, ${f(ISLE.east)} + coast(p.y, 4.) - p.x), ${f(ISLE.half)} - abs(p.y));
	l = max(l, ${f(MAIN.shore)} + coast(p.y, 7.) - p.x);
	${KEYS.map(([x, z, r]) => `l = max(l, ${f(r)} + coast(p.x + p.y, 3.) * .4 - distance(p, vec2(${f(x)}, ${f(z)})));`).join('\n\t')}
	return l;
}
/** Distance to the middle of the next street, for both directions; 999 = no street here */
vec2 streets(vec2 p) {
	if (p.x > 0.) return vec2(
		min(min(abs(p.x - ${f(AVENUES[0])}), abs(p.x - ${f(AVENUES[1])})), min(abs(p.x - ${f(AVENUES[2])}), abs(p.x - ${f(AVENUES[3])}))),
		p.x < 345. ? abs(mod(p.y - ${f(ISLE.street.from)} + 50., 100.) - 50.) : 999.);
	if (p.x < ${f(MAIN.shore)}) return vec2(abs(mod(p.x - ${f(MAIN.x)} + 60., 120.) - 60.), abs(mod(p.y - ${f(MAIN.z)} + 60., 120.) - 60.));
	return vec2(999);
}`;
