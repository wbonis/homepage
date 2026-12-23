// The shared village as this browser knows it: which houses are lit, by whom does not matter.
// Talks to /api/xmas/*. If the server cannot be reached, the own light burns only here.
import { HOUSES } from './layout.ts';

export interface VillageState {
	readonly lit: ReadonlySet<number>;
	readonly lanterns: number;
	/** Own house, 'lantern' when all houses were lit, null before lighting */
	readonly mine: number | 'lantern' | null;
	readonly star: boolean;
	/** false: the own light did not reach the server */
	readonly shared: boolean;
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export interface VillageOptions {
	fetcher?: Fetcher;
	storage?: Pick<Storage, 'getItem' | 'setItem'>;
}

const ID_KEY = 'xmas-id';
const MINE_KEY = 'xmas-mine';

function safeStorage(storage: VillageOptions['storage']) {
	return {
		get(key: string): string | null {
			try {
				return storage?.getItem(key) ?? null;
			} catch {
				return null;
			}
		},
		set(key: string, value: string) {
			try {
				storage?.setItem(key, value);
			} catch {
				// storage blocked: the light is simply forgotten when the tab closes
			}
		},
	};
}

const isHouse = (v: unknown): v is number =>
	Number.isInteger(v) && (v as number) >= 0 && (v as number) < HOUSES;

function readView(data: unknown): { houses: number[]; lanterns: number } | null {
	const d = data as { houses?: unknown; lanterns?: unknown } | null;
	if (!d || !Array.isArray(d.houses) || !d.houses.every(isHouse)) return null;
	if (!Number.isInteger(d.lanterns) || (d.lanterns as number) < 0) return null;
	return { houses: d.houses, lanterns: d.lanterns as number };
}

function readMine(raw: string | null): VillageState['mine'] {
	if (raw === 'lantern') return raw;
	return raw !== null && /^\d{1,2}$/.test(raw) && isHouse(Number(raw)) ? Number(raw) : null;
}

export function createVillage(options: VillageOptions = {}) {
	const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
	const store = safeStorage(options.storage);
	const known = store.get(ID_KEY);
	const id = known ?? crypto.randomUUID();
	if (!known) store.set(ID_KEY, id);
	let state: VillageState = {
		lit: new Set(),
		lanterns: 0,
		mine: readMine(store.get(MINE_KEY)),
		star: false,
		shared: true,
	};

	function apply(houses: readonly number[], lanterns: number, patch: Partial<VillageState> = {}) {
		const next = { ...state, ...patch };
		// a light the server does not know (offline) keeps burning here
		const own = !next.shared && typeof next.mine === 'number' ? [next.mine] : [];
		const lit = new Set([...houses, ...own]);
		state = { ...next, lit, lanterns, star: lit.size >= HOUSES };
	}

	async function call(url: string, init?: RequestInit): Promise<unknown> {
		const res = await fetcher(url, init);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return ((await res.json()) as { data?: unknown }).data;
	}

	function lightHere(wish: number | undefined) {
		const free = [...Array(HOUSES).keys()].find((h) => !state.lit.has(h));
		const house = wish !== undefined && !state.lit.has(wish) ? wish : free;
		apply([...state.lit], state.lanterns, { mine: house ?? 'lantern', shared: false });
	}

	return {
		get state() {
			return state;
		},
		async refresh() {
			try {
				const view = readView(await call('/api/xmas/village'));
				if (view) apply(view.houses, view.lanterns);
			} catch {
				// next poll tries again
			}
		},
		async light(wish?: number) {
			try {
				const data = await call('/api/xmas/light', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ id, house: wish }),
				});
				const view = readView(data);
				const { house, full } = data as { house: unknown; full: unknown };
				if (!view || full) throw new Error('no light');
				const mine = isHouse(house) ? house : 'lantern';
				apply(view.houses, view.lanterns, { mine, shared: true });
				store.set(MINE_KEY, String(mine));
			} catch {
				lightHere(wish);
			}
		},
	};
}

export type Village = ReturnType<typeof createVillage>;
