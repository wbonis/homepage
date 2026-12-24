import type { HtmlTagDescriptor, Plugin } from 'vite';

export function prefetch(): Plugin {
	return {
		name: 'prefetch',

		enforce: 'post',
		apply: 'build',

		transformIndexHtml: (html, ctx) => {
			// the greeting pages are on their own: they neither get nor cause prefetches
			if (ctx.path !== '/index.html') return html;
			const tags = Object.keys(ctx.bundle)
				.filter(
					(v) => !v.toString().endsWith('webp') && !/xmas|silvester|greetings/.test(v.toString()),
				)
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
