import type { HtmlTagDescriptor, Plugin } from 'vite';

export function prefetch(): Plugin {
	return {
		name: 'prefetch',

		enforce: 'post',
		apply: 'build',

		transformIndexHtml: (html, ctx) => {
			// /xmas/ is a page of its own: neither gets nor causes prefetches
			if (ctx.path !== '/index.html') return html;
			const tags = Object.keys(ctx.bundle)
				.filter((v) => !v.toString().endsWith('webp') && !v.toString().includes('xmas'))
				.map(
					(chunkName) =>
						({
							injectTo: 'head',
							tag: 'link',
							attrs: {
								rel: 'prefetch',
								href: `/${chunkName}`,
							},
						}) as HtmlTagDescriptor,
				);

			return {
				html,
				tags,
			};
		},
	};
}
