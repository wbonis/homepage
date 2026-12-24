// Curves the marble follows, and the trough around them. Plain numbers, no Babylon: the tests and
// the picture use the same points.

export type Vec = readonly [number, number, number];

export interface Path {
	points: readonly Vec[];
	/** Distance from the start to every point */
	lengths: readonly number[];
	/** Where the track leans or turns over: what is up at every point */
	ups?: readonly Vec[];
}

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec, b: Vec, k = 1): Vec => [
	a[0] + b[0] * k,
	a[1] + b[1] * k,
	a[2] + b[2] * k,
];
export const length = (a: Vec) => Math.hypot(...a);
export const unit = (a: Vec): Vec => {
	const l = length(a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
export const cross = (a: Vec, b: Vec): Vec => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
];

export function toPath(points: readonly Vec[], ups?: readonly Vec[]): Path {
	let sum = 0;
	const lengths = points.map((p, i) => (sum += i ? length(sub(p, points[i - 1])) : 0));
	return { points, lengths, ups };
}

export const total = (path: Path) => path.lengths[path.lengths.length - 1];

/** Smooth curve through the given points (centripetal Catmull-Rom would overshoot less, but the
 * control points are close to evenly spaced), sampled about every `step` meters */
export function smooth(knots: readonly Vec[], step = 0.25): Path {
	const at = (i: number) => knots[Math.min(knots.length - 1, Math.max(0, i))];
	const points: Vec[] = [];
	for (let i = 0; i < knots.length - 1; i++) {
		const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		const n = Math.max(2, Math.round(length(sub(c, b)) / step));
		for (let k = 0; k < n; k++) points.push(blend(a, b, c, d, k / n));
	}
	return toPath([...points, at(knots.length - 1)]);
}

function blend(a: Vec, b: Vec, c: Vec, d: Vec, t: number): Vec {
	const one = (i: 0 | 1 | 2) =>
		0.5 *
		(2 * b[i] +
			(c[i] - a[i]) * t +
			(2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t +
			(3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t);
	return [one(0), one(1), one(2)];
}

export interface Spot {
	at: Vec;
	/** Direction of travel */
	ahead: Vec;
}

export function spotAt(path: Path, distance: number): Spot {
	const d = Math.min(total(path), Math.max(0, distance));
	const next = path.lengths.findIndex((l) => l >= d);
	const i = Math.max(1, next);
	const [a, b] = [path.points[i - 1], path.points[i]];
	const t = (d - path.lengths[i - 1]) / (path.lengths[i] - path.lengths[i - 1] || 1);
	const step = sub(b, a);
	return { at: add(a, step, t), ahead: unit(step) };
}

export interface Surface {
	positions: Float32Array;
	indices: Uint32Array;
}

/** How far the walls reach, in degrees from straight down: left and right of the direction */
export interface Profile {
	radius: number;
	left: number;
	right: number;
	/** Moves the whole surface away from the marble: the outside of the metal */
	sink?: number;
}

const ARC = 14;

/** What is up for the marble at a point: the sky, unless the path leans there */
function upright({ ups }: Path, i: number, ahead: Vec): Vec {
	const up = ups?.[i] ?? [0, 1, 0];
	const along = up[0] * ahead[0] + up[1] * ahead[1] + up[2] * ahead[2];
	return unit(add(up, ahead, -along));
}

/** Inner face of a trough; the path runs along its lowest line */
export function trough(path: Path, { radius, left, right, sink = 0 }: Profile): Surface {
	const { points } = path;
	const positions = new Float32Array(points.length * (ARC + 1) * 3);
	points.forEach((p, i) => {
		const ahead = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
		const up = upright(path, i, ahead);
		const side = cross(up, ahead); // to the right in Babylon's left-handed world
		for (let k = 0; k <= ARC; k++) {
			const angle = ((-left + ((left + right) * k) / ARC) * Math.PI) / 180;
			const q = add(
				add(p, side, Math.sin(angle) * radius),
				up,
				(1 - Math.cos(angle)) * radius - sink,
			);
			positions.set(q, (i * (ARC + 1) + k) * 3);
		}
	});
	const indices: number[] = [];
	for (let i = 0; i < points.length - 1; i++)
		for (let k = 0; k < ARC; k++) {
			const a = i * (ARC + 1) + k;
			const b = a + ARC + 1;
			indices.push(a, a + 1, b, a + 1, b + 1, b);
		}
	return { positions, indices: new Uint32Array(indices) };
}
