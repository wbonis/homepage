// The layout of the machine: where every part stands. All lengths in meters of the giant toy.
import { smooth, spotAt, total, type Path, type Spot, type Vec } from './path.ts';

export const MARBLE = 0.5;
export const TABLE_Y = 6;

const SPIRAL = { radius: 5.2, top: 16, bottom: TABLE_Y + 1.35, turns: 2 };

/** Down around the bottle, then straight out onto the table */
function spiral(): Path {
	const knots: Vec[] = [];
	const n = 48;
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		const angle = -Math.PI / 2 - (1 - t) * SPIRAL.turns * 2 * Math.PI;
		// flatter at the end, so the marble leaves level
		const y = SPIRAL.bottom + (SPIRAL.top - SPIRAL.bottom) * (1 - t) ** 1.15;
		knots.push([Math.cos(angle) * SPIRAL.radius, y, Math.sin(angle) * SPIRAL.radius]);
	}
	const exit = knots[n];
	return smooth([...knots, [2, exit[1] - 0.03, exit[2]], [4.4, exit[1] - 0.06, exit[2]]]);
}

export const spiralPath = spiral();

export const DOMINO = { height: 2.7, width: 2, thick: 0.26, gap: 1.2, count: 44 } as const;

/** The curve the photo dominoes stand on */
export const dominoCurve = smooth([
	[4, TABLE_Y, -5.2],
	[11, TABLE_Y, -5.2],
	[18, TABLE_Y, -2.4],
	[21.5, TABLE_Y, 4],
	[21.5, TABLE_Y, 12],
	[25, TABLE_Y, 18.6],
	[32, TABLE_Y, 22],
	[40, TABLE_Y, 22],
	[50, TABLE_Y, 22],
	[60, TABLE_Y, 22],
]);

export const dominoes: readonly Spot[] = Array.from({ length: DOMINO.count }, (_, i) =>
	spotAt(dominoCurve, 1.6 + i * DOMINO.gap),
);

const last = dominoes[dominoes.length - 1];

/** The marble that waits behind the last domino, at the top of the chimes */
export const chimeStart: Vec = [last.at[0] + 1.6, TABLE_Y + 0.02, last.at[2]];

const TABLE_FROM = [3.6, -9] as const;
const tableEnd = chimeStart[0] - 0.35;
export const TABLE: { at: Vec; size: Vec } = {
	at: [(TABLE_FROM[0] + tableEnd) / 2, TABLE_Y - 0.4, TABLE_FROM[1] + 17],
	size: [tableEnd - TABLE_FROM[0], 0.8, 34],
};

/** One long, even slope: the marble keeps its pace, so the notes keep their rhythm */
export const chimePath: Path = smooth([
	[chimeStart[0] - 0.6, TABLE_Y + 0.02, chimeStart[2]],
	[chimeStart[0] + 1, TABLE_Y, chimeStart[2]],
	[chimeStart[0] + 7, TABLE_Y - 0.6, chimeStart[2] - 0.6],
	[chimeStart[0] + 13, TABLE_Y - 1.2, chimeStart[2] - 5],
	[chimeStart[0] + 14, TABLE_Y - 1.9, chimeStart[2] - 13],
	[chimeStart[0] + 9, TABLE_Y - 2.5, chimeStart[2] - 20],
	[chimeStart[0] + 6, TABLE_Y - 3.1, chimeStart[2] - 28],
	[chimeStart[0] + 9, TABLE_Y - 3.7, chimeStart[2] - 36],
	[chimeStart[0] + 9, TABLE_Y - 4.2, chimeStart[2] - 43],
]);

export const chimeEnd = chimePath.points[chimePath.points.length - 1];

/** The old year: digits of loose blocks. The disco ball hangs drawn back and swings into it. */
export const BLOCK = 0.9;
const GLYPHS: Record<string, readonly string[]> = {
	'0': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
	'2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
	'6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
	'7': ['#####', '....#', '....#', '...#.', '...#.', '..#..', '..#..', '..#..'],
};
export const yearAt: Vec = [chimeEnd[0], 0, chimeEnd[2] - 24];

/** Centers of the blocks of a number, standing on the floor and facing +z */
export function blocksOf(text: string, at: Vec = yearAt, depth = 2): Vec[] {
	const wide = text.length * 6 - 1;
	return [...text].flatMap((digit, d) =>
		GLYPHS[digit].flatMap((row, r) =>
			[...row].flatMap((cell, k): Vec[] =>
				cell === '#'
					? Array.from(
							{ length: depth },
							(_, z): Vec => [
								at[0] - (d * 6 + k - (wide - 1) / 2) * BLOCK,
								at[1] + (GLYPHS[digit].length - 1 - r + 0.5) * BLOCK,
								at[2] - (z - (depth - 1) / 2) * BLOCK,
							],
						)
					: [],
			),
		),
	);
}

export const DISCO = { radius: 2.2, rope: 17, back: 66, mass: 90 } as const;
export const pivot: Vec = [yearAt[0], DISCO.rope + 3.6, yearAt[2] + 1];
export const discoStart: Vec = [
	pivot[0],
	pivot[1] - Math.cos((DISCO.back * Math.PI) / 180) * DISCO.rope,
	pivot[2] + Math.sin((DISCO.back * Math.PI) / 180) * DISCO.rope,
];
