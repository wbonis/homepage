import { execSync } from 'node:child_process';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import UnpluginIcons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';
import { imagetools } from 'vite-imagetools';
import { VitePWA } from 'vite-plugin-pwa';
import { browserslistToTargets } from 'lightningcss';
import browserslist from 'browserslist';

import { prefetch } from './prefetch-plugin.ts';
import { blogSeo } from './blog-seo-plugin.ts';
import { photosManifest } from './photos-plugin.ts';

const commitDate = execSync('git log -1 --format="%cd" --date=format:"%Y.%m.%d %H:%M"')
	.toString()
	.trim();
const commitHash = execSync('git log -1 --format="%h"').toString().trim();

export default defineConfig({
	plugins: [
		svelte(),
		prefetch(),
		blogSeo(),
		photosManifest(),

		UnpluginIcons({ autoInstall: true, compiler: 'svelte' }),
		VitePWA({
			// The desktop app is only at /; the greeting pages are on their own (public/pages-sw.js)
			workbox: {
				globIgnores: [
					'**/node_modules/**/*',
					'{xmas,silvester,silvester2026}/**',
					'**/{xmas,silvester,silvester2026,greetings}-*',
					'pages-sw.js',
				],
				navigateFallbackAllowlist: [/^\/(\?.*)?$/],
				importScripts: ['pages-sw.js'],
			},
			includeAssets: [
				'robots.txt',
				'app-icons/finder/32.png',
				'cover-image.png',
				'cursors/(normal|link|text|help)-select.svg',
				'**/*.mp3',
			],
			manifest: {
				name: 'Mac OS Monterey Svelte Web',
				short_name: 'macOS Svelte',
				theme_color: '#ffffff',
				description: 'Mac OS Monterey Web written in Svelte',
				icons: [
					{
						src: 'app-icons/finder/128.png',
						sizes: '128x128',
						type: 'image/png',
					},
					{
						src: 'app-icons/finder/192.png',
						sizes: '192x192',
						type: 'image/png',
					},
					{
						src: 'app-icons/finder/256.png',
						sizes: '256x256',
						type: 'image/png',
					},
					{
						src: 'app-icons/finder/512.png',
						sizes: '512x512',
						type: 'image/png',
					},
					{
						src: 'app-icons/finder/512.png',
						sizes: '512x512',
						type: 'image/png',
						purpose: 'any maskable',
					},
				],
			},
		}),
		imagetools({}),
	],
	resolve: {
		alias: {
			'🍎': new URL('./src/', import.meta.url).pathname,
		},
	},
	server: {
		// pnpm dev:api runs the contact server (server/) on 8788
		proxy: { '/api': 'http://localhost:8788' },
	},
	build: {
		minify: 'terser',
		cssMinify: 'lightningcss',
		rollupOptions: {
			// or shared helpers end up in the desktop app, and a greeting page starts that app too
			experimental: { chunkOptimization: { mergeCommonChunks: false } },
			input: {
				index: new URL('./index.html', import.meta.url).pathname,
				xmas: new URL('./xmas/index.html', import.meta.url).pathname,
				silvester: new URL('./silvester/index.html', import.meta.url).pathname,
				silvester2026: new URL('./silvester2026/index.html', import.meta.url).pathname,
			},
			output: {
				codeSplitting: {
					groups: [{ name: 'greetings-shared', test: /\/src\/greetings\// }],
				},
				// the 3D engine is only for /silvester2026/; the rules above go by the name
				chunkFileNames: ({ moduleIds }) =>
					moduleIds.some((id) => id.includes('@babylonjs'))
						? 'assets/silvester2026-3d-[name]-[hash].js'
						: 'assets/[name]-[hash].js',
				assetFileNames: ({ names }) =>
					names.some((name) => name.endsWith('.wasm'))
						? 'assets/silvester2026-[name]-[hash][extname]'
						: 'assets/[name]-[hash][extname]',
			},
		},
	},
	define: {
		__APP_VERSION__: JSON.stringify(`${commitDate} (${commitHash})`),
	},
	css: {
		transformer: 'lightningcss',
		lightningcss: {
			targets: browserslistToTargets(browserslist('defaults, not IE 11, not IE_Mob 11, not dead')),
		},
	},
});
