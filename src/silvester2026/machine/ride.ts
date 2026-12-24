// The wild part: cannon, funnel, looping, jump, bottles, fuse. Layout only, like course.ts.
import { chimeEnd, discoStart, DISCO, MARBLE, yearAt } from './course.ts';
import { add, length, smooth, sub, toPath, unit, type Path, type Vec } from './path.ts';

/** The marble rolls into the barrel here */
export const cannonAt: Vec = [chimeEnd[0], chimeEnd[1] + MARBLE, chimeEnd[2] - 1.2];
export const FLIGHT = 3.7;

/** A gravity well on top of a tower: marbles circle in it and fall through the hole */
export const FUNNEL = { at: [104, 27, 20] as Vec, top: 6.5, hole: 0.95, depth: 4.6, wall: 1.3 };

/** Height above the hole at a distance from the middle */
export const funnelHeight = (r: number) =>
	FUNNEL.depth * ((1 - FUNNEL.hole / r) / (1 - FUNNEL.hole / FUNNEL.top)) ** 1.5;

/** Radius and height of the funnel from the hole to the rim and up its wall */
export const funnelShape: readonly (readonly [number, number])[] = [
	...Array.from({ length: 25 }, (_, i) => {
		const r = FUNNEL.hole + ((FUNNEL.top - FUNNEL.hole) * i) / 24;
		return [r, funnelHeight(r)] as const;
	}),
	[FUNNEL.top + 0.25, FUNNEL.depth + 0.6],
	[FUNNEL.top + 0.3, FUNNEL.depth + FUNNEL.wall],
];

/** Where the shot comes down: on the slope, so that it goes on around the middle */
export const landing: Vec = (() => {
	const [dx, dz] = [FUNNEL.at[0] - cannonAt[0], FUNNEL.at[2] - cannonAt[2]];
	const l = Math.hypot(dx, dz);
	const r = FUNNEL.top - 2;
	return [
		FUNNEL.at[0] - (dz / l) * r,
		FUNNEL.at[1] + funnelHeight(r) + MARBLE + 0.3,
		FUNNEL.at[2] + (dx / l) * r,
	];
})();

const LOOP = { radius: 4.4, at: [104, 2.6, -9] as Vec, aside: 2.4 };
const TURN = 11;
/** How far the track leans into the turn */
const BANK = (38 * Math.PI) / 180;
const SKY: Vec = [0, 1, 0];

/** In the looping, up is the way to its middle */
const loopUp = ([, y, z]: Vec): Vec => unit([0, LOOP.at[1] + LOOP.radius - y, LOOP.at[2] - z]);

/** Leans towards the middle of the turn, and is level again at both ends */
function turnUp([x, , z]: Vec): Vec {
	const inward = unit([LOOP.at[0] - LOOP.aside - TURN - x, 0, LOOP.at[2] - 1.5 - z]);
	const done = Math.atan2(inward[2], -inward[0]) / (Math.PI / 2);
	const near = Math.min(1, Math.max(0, Math.min(done, 1 - done) / 0.3));
	const lean = BANK * near * near * (3 - 2 * near);
	return add([0, Math.cos(lean), 0], inward, Math.sin(lean));
}

function loopTheLoop(): Vec[] {
	const [x, y, z] = LOOP.at;
	return Array.from({ length: 49 }, (_, i) => {
		const a = (i / 48) * Math.PI * 2;
		return [
			x - (LOOP.aside * i) / 48,
			y + (1 - Math.cos(a)) * LOOP.radius,
			z - Math.sin(a) * LOOP.radius,
		];
	});
}

function ride(): Path {
	const [x, y, z] = LOOP.at;
	const [fx, fy, fz] = FUNNEL.at;
	const down = smooth([
		[fx, fy - 2.1, fz + 1.6],
		[fx, fy - 2.5, fz - 1],
		[fx, fy - 4, fz - 5],
		[fx, fy - 11, fz - 11],
		[fx, fy - 18.5, fz - 17],
		[fx, y + 1.5, z + 6],
		[x, y, z],
	]);
	const out: Vec = [x - LOOP.aside, y, z];
	const turn = Array.from({ length: 25 }, (_, i): Vec => {
		const a = ((i / 24) * Math.PI) / 2;
		return [out[0] - TURN * (1 - Math.cos(a)), y, z - 1.5 - TURN * Math.sin(a)];
	});
	const [ex, , ez] = turn[turn.length - 1];
	const kick = smooth([
		[ex, y, ez],
		[ex - 3, y, ez],
		[ex - 5.5, y + 0.7, ez],
		[ex - 7.6, y + 1.9, ez],
	]);
	const rail = (points: readonly Vec[], up: (at: Vec) => Vec) =>
		points.map((at) => ({ at, up: up(at) }));
	const all = [
		...rail(down.points, () => SKY),
		...rail(loopTheLoop().slice(1), loopUp),
		...rail(smooth(turn).points, turnUp),
		...rail(kick.points, () => SKY),
	];
	const rails = all.filter(({ at }, i) => !i || length(sub(at, all[i - 1].at)) > 0.02);
	return toPath(
		rails.map(({ at }) => at),
		rails.map(({ up }) => up),
	);
}

export const ridePath = ride();
/** Up to here the track is open, so that the marble can drop in; after it, it holds on */
export const RIDE_OPEN = 12;
export const jump = ridePath.points[ridePath.points.length - 1];

/** The burning hoop hangs in the middle of the jump */
export const hoop: Vec = [jump[0] - 8, jump[1] + 2.2, jump[2]];
/** Speed that the turbo at the end of the ramp gives */
export const TURBO: Vec = [-16.5, 7.2, 0];

export const PIN = { height: 3.4, radius: 0.52, mass: 0.8 } as const;
const pinsAt: Vec = [jump[0] - 24, 0, jump[2]];
export const pins: readonly Vec[] = [0, 1, 2, 3].flatMap((row) =>
	Array.from(
		{ length: row + 1 },
		(_, i): Vec => [pinsAt[0] - row * 1.5, PIN.height / 2, pinsAt[2] + (i - row / 2) * 1.75],
	),
);

/** Burns once around the square and up the cord that holds the mirror ball back */
export const fusePath = smooth([
	[pinsAt[0] - 2, 0.12, pinsAt[2] - 4],
	[pinsAt[0] + 4, 0.12, pinsAt[2] - 9],
	[yearAt[0] + 15, 0.12, yearAt[2] + 5],
	[yearAt[0] + 5, 0.12, yearAt[2] + 7],
	[yearAt[0] - 7, 0.12, yearAt[2] + 6],
	[yearAt[0] - 13, 0.12, yearAt[2] + 11],
	[yearAt[0] - 7, 0.12, yearAt[2] + 17],
	[discoStart[0] - 0.8, 0.3, discoStart[2]],
	[discoStart[0], 3, discoStart[2]],
	[discoStart[0], discoStart[1] - DISCO.radius, discoStart[2]],
]);
export const COUNTDOWN = 10;
