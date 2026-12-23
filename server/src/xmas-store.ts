// Lights of the shared Christmas village (/xmas/): one per visitor, first in the 23 houses, then
// as sky lanterns. SQLite built into Node, one file in DATA_DIR (outside the deploy path); without
// DATA_DIR in memory, so the lights are lost on a restart. Stored: random browser id, house, time.
// No address, no name. Unit tests: server/test/xmas.test.ts.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const HOUSES = 23;
/** Most lights kept (houses and lanterns): bounds the file if somebody plays with fresh ids */
const MAX_LIGHTS = 5000;

export interface VillageView {
	/** Lit houses, 0..22, ascending */
	houses: number[];
	lanterns: number;
}

export interface Lit {
	/** null: a lantern, all houses were lit already */
	house: number | null;
	/** true: the cap is reached, nothing was stored */
	full: boolean;
}

export interface Village {
	light(id: string, wish?: number): Lit;
	view(): VillageView;
	close(): void;
}

function openDb(dataDir: string | undefined): DatabaseSync {
	if (dataDir) mkdirSync(dataDir, { recursive: true });
	const db = new DatabaseSync(dataDir ? join(dataDir, 'xmas.sqlite') : ':memory:');
	db.exec('PRAGMA busy_timeout = 2000; PRAGMA journal_mode = WAL;');
	db.exec(
		'CREATE TABLE IF NOT EXISTS xmas_light (id TEXT PRIMARY KEY, house INTEGER UNIQUE, at INTEGER NOT NULL)',
	);
	return db;
}

function pickHouse(taken: readonly number[], wish: number | undefined): number | null {
	if (wish !== undefined && !taken.includes(wish)) return wish;
	for (let house = 0; house < HOUSES; house++) if (!taken.includes(house)) return house;
	return null;
}

export function openVillage(dataDir: string | undefined, maxLights = MAX_LIGHTS): Village {
	const db = openDb(dataDir);
	const mine = db.prepare('SELECT house FROM xmas_light WHERE id = ?');
	const lit = db.prepare('SELECT house FROM xmas_light WHERE house IS NOT NULL ORDER BY house');
	const count = db.prepare('SELECT count(*) AS n FROM xmas_light');
	const insert = db.prepare('INSERT INTO xmas_light (id, house, at) VALUES (?, ?, ?)');
	const houses = () => lit.all().map((row) => Number(row.house));
	const total = () => Number(count.get()?.n ?? 0);

	function add(id: string, wish: number | undefined): Lit {
		const known = mine.get(id);
		if (known) return { house: known.house === null ? null : Number(known.house), full: false };
		if (total() >= maxLights) return { house: null, full: true };
		const house = pickHouse(houses(), wish);
		insert.run(id, house, Date.now());
		return { house, full: false };
	}

	return {
		light(id, wish) {
			// IMMEDIATE: a second Node process waits here instead of taking the same house
			db.exec('BEGIN IMMEDIATE');
			try {
				const result = add(id, wish);
				db.exec('COMMIT');
				return result;
			} catch (err) {
				db.exec('ROLLBACK');
				throw err;
			}
		},
		view() {
			const list = houses();
			return { houses: list, lanterns: total() - list.length };
		},
		close: () => db.close(),
	};
}
