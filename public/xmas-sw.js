// Part of the service worker (workbox importScripts, see vite.config.ts). Workers from before
// /xmas/ existed answer that address with the desktop app. If a tab is on /xmas/ while this
// version installs, take over at once and load the tab again; other tabs keep the update prompt.
const xmasTabs = async () => {
	const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
	return tabs.filter((tab) => new URL(tab.url).pathname.startsWith('/xmas'));
};
let takeOver = false;

self.addEventListener('install', (event) => {
	// only when an older worker is in charge: a first visit already got the right page
	if (!self.registration.active) return;
	event.waitUntil(
		xmasTabs().then((tabs) => {
			takeOver = tabs.length > 0;
			return takeOver ? self.skipWaiting() : undefined;
		}),
	);
});

self.addEventListener('activate', () => {
	if (!takeOver) return;
	// not in waitUntil: the reloaded page waits for the activation to end, so that would deadlock
	self.clients
		.claim()
		.then(xmasTabs)
		.then((tabs) => tabs.forEach((tab) => tab.navigate('/xmas/')));
});
