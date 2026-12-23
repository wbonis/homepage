// API of the shared Christmas village:
//   GET  /api/xmas/village  -> { success, data: { houses, lanterns } }
//   POST /api/xmas/light    { id: uuid, house?: 0..22 } -> the same plus { house, full }
// POST order: same origin -> config -> client IP -> rate limit -> type and size -> fields -> store.
// Unit tests: server/test/xmas.test.ts.
import { z } from 'zod';
import { clientIp, rateKey } from './client-ip.ts';
import { loadNetConfig } from './config.ts';
import { sameOrigin } from './handler.ts';
import type { Logger } from './log.ts';
import { createRateLimiter } from './rate-limit.ts';
import { HOUSES, openVillage, type Village } from './xmas-store.ts';

const MAX_BODY_BYTES = 1024;
/** Generous: a whole family behind one address lights its houses */
const LIMIT = { max: 20, windowMs: 600_000 };

const lightSchema = z.object({
	id: z.uuid(),
	house: z
		.number()
		.int()
		.min(0)
		.max(HOUSES - 1)
		.optional(),
});

export interface XmasOptions {
	env: () => Record<string, string | undefined>;
	dev: boolean;
	log: Logger;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'no-store',
			...headers,
		},
	});
}
const fail = (status: number, error: string, headers?: Record<string, string>) =>
	json(status, { success: false, error }, headers);

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

export function createXmasHandler({ env, dev, log }: XmasOptions) {
	const limiter = createRateLimiter(LIMIT);
	let store: Village | null = null;

	/** Opened on first use, so a broken DATA_DIR never stops the homepage or the contact form. */
	function village(): Village {
		if (!store) {
			const dir = env().DATA_DIR || undefined;
			store = openVillage(dir);
			if (!dir) log.warn('xmas: no DATA_DIR, lights are lost on a restart');
		}
		return store;
	}

	function guarded(run: () => Response): Response {
		try {
			return run();
		} catch (err) {
			log.error('xmas: store failed', { code: (err as { code?: string }).code });
			return fail(503, 'server');
		}
	}

	async function light(request: Request, socketAddress?: string): Promise<Response> {
		if (!sameOrigin(request.headers)) return fail(403, 'origin');
		const net = loadNetConfig(env(), dev);
		const ip = net && clientIp(request.headers, socketAddress, net.ipSource, net.trustedProxies);
		if (!ip) {
			log.error('xmas: no client IP, check CLIENT_IP_HEADER');
			return fail(503, 'server');
		}
		const limit = limiter.hit(rateKey(ip));
		if (!limit.allowed)
			return fail(429, 'too-many', { 'retry-after': String(limit.retryAfterSeconds) });
		if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? ''))
			return fail(415, 'input');
		const text = await request.text();
		if (text.length > MAX_BODY_BYTES) return fail(413, 'too-large');
		const parsed = lightSchema.safeParse(parseJson(text));
		if (!parsed.success) return fail(400, 'input');
		const { id, house } = parsed.data;
		return guarded(() => {
			const lit = village().light(id, house);
			return json(200, { success: true, data: { ...lit, ...village().view() } });
		});
	}

	return {
		light,
		village: async () => guarded(() => json(200, { success: true, data: village().view() })),
	};
}
