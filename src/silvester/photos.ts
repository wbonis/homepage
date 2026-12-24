// The photos in fotos/. The page also works without them: missing ones leave no empty frame.
const files = import.meta.glob<string>('./fotos/silvester-*.webp', {
	eager: true,
	query: '?url',
	import: 'default',
});

export const photoUrl = (name: string): string | undefined =>
	Object.entries(files).find(([path]) => path.includes(`/silvester-${name}.`))?.[1];

/** Fills every <img data-photo> and removes the frames of missing ones. */
export function hangPhotos() {
	for (const img of Array.from(document.querySelectorAll<HTMLImageElement>('img[data-photo]'))) {
		const url = photoUrl(img.dataset.photo ?? '');
		if (url) img.src = url;
		else (img.closest('[data-frame]') ?? img).remove();
	}
}
