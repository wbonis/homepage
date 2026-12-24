// Part of the service worker (workbox importScripts, see vite.config.ts). The desktop app is
// only at /, but older workers answer every address with it, so pages like /xmas/ or /silvester/
// would show the desktop. Such a worker is replaced at once, even when no tab is on one of these
// pages yet: waiting for the update prompt would leave the next visit stuck on the desktop.
// Workers that leave the other pages alone keep the normal update prompt.
const LEAVES_PAGES_ALONE = 'pages-known';
// Files of the replaced version, for desktop tabs that are still open with it
const OLD_ASSETS = 'xmas-old-assets';
let takeOver = false;

async function keepOldAssets() {
	const names = (await caches.keys()).filter((name) => name.includes('-precache-'));
	const target = await caches.open(OLD_ASSETS);
	for (const name of names) {
		const cache = await caches.open(name);
		for (const request of await cache.keys()) {
			if (!new URL(request.url).pathname.startsWith('/assets/')) continue;
			const response = await cache.match(request);
			if (response) await target.put(request, response);
		}
	}
}

async function prepare() {
	const known = await caches.has(LEAVES_PAGES_ALONE);
	if (known) {
		await caches.delete(OLD_ASSETS);
		return;
	}
	if (self.registration.active) {
		await keepOldAssets();
		takeOver = true;
		await self.skipWaiting();
		return;
	}
	await caches.open(LEAVES_PAGES_ALONE);
}

async function showPages() {
	await caches.open(LEAVES_PAGES_ALONE);
	await self.clients.claim();
	const tabs = await self.clients.matchAll({ type: 'window' });
	tabs.filter((tab) => new URL(tab.url).pathname !== '/').forEach((tab) => tab.navigate(tab.url));
}

self.addEventListener('install', (event) => event.waitUntil(prepare()));

self.addEventListener('activate', () => {
	// not in waitUntil: the reloaded page waits for the activation to end, so that would deadlock
	if (takeOver) void showPages();
});

// File names in /assets/ carry a hash, so any cached copy is the right one
self.addEventListener('fetch', (event) => {
	const { origin, pathname } = new URL(event.request.url);
	if (origin !== self.location.origin || !pathname.startsWith('/assets/')) return;
	event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)));
});
