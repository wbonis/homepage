// The light that metal, glass and lacquer reflect: a photo studio at night, worked out pixel by
// pixel. No file to load, the same on every device.
import { Constants } from '@babylonjs/core/Engines/constants.js';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture.js';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture.js';
import { HDRFiltering } from '@babylonjs/core/Materials/Textures/Filtering/hdrFiltering.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CubeMapToSphericalPolynomialTools } from '@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial.js';
import { ToHalfFloat } from '@babylonjs/core/Misc/textureTools.js';
import type { Scene } from '@babylonjs/core/scene.js';

type Rgb = readonly [number, number, number];

interface Lamp {
	/** Where it hangs */
	dir: Vector3;
	/** Half size to the side and up, seen from the middle */
	size: readonly [number, number];
	color: Rgb;
}

const lamp = (x: number, y: number, z: number, w: number, h: number, color: Rgb): Lamp => ({
	dir: new Vector3(x, y, z).normalize(),
	size: [w, h],
	color,
});

const LAMPS: readonly Lamp[] = [
	lamp(0.15, 1, 0.2, 0.55, 0.3, [9, 7.4, 5.4]),
	lamp(-1, 0.45, 0.4, 0.16, 0.6, [10, 4.6, 1.8]),
	lamp(1, 0.4, -0.7, 0.16, 0.6, [1.8, 3.6, 10]),
	lamp(0.5, 0.35, 1, 0.75, 0.09, [9, 3, 5.6]),
	lamp(-0.6, 0.5, -1, 0.7, 0.07, [9, 7, 4]),
	// the lit terrace, from below
	lamp(0.25, -1, 0.3, 0.6, 0.42, [1.7, 0.95, 0.75]),
];

const UP = new Vector3(0, 1, 0);
const soft = (d: number) => 1 / (1 + Math.exp(d * 26));

function radiance(dir: Vector3): Rgb {
	const rise = Math.max(0, dir.y);
	const haze = Math.exp(-Math.abs(dir.y) * 7);
	const sky: Rgb = [0.035 + haze * 0.62, 0.05 + haze * 0.26, 0.13 + haze * 0.38 + rise * 0.08];
	const dark = dir.y < 0 ? 0.3 : 1;
	return LAMPS.reduce<Rgb>(
		(sum, { dir: to, size, color }) => {
			if (Vector3.Dot(dir, to) < 0.2) return sum;
			const side = Vector3.Cross(UP, to).normalize();
			const x = Math.abs(Vector3.Dot(dir, side)) - size[0];
			const y = Math.abs(Vector3.Dot(dir, Vector3.Cross(to, side))) - size[1];
			const on = soft(x) * soft(y);
			return [sum[0] + color[0] * on, sum[1] + color[1] * on, sum[2] + color[2] * on];
		},
		[sky[0] * dark, sky[1] * dark, sky[2] * dark],
	);
}

/** Direction of a pixel; faces in the order +x -x +y -y +z -z */
function toward(face: number, u: number, v: number): Vector3 {
	const all = [
		[1, -v, -u],
		[-1, -v, u],
		[u, 1, v],
		[u, -1, -v],
		[u, -v, 1],
		[-u, -v, -1],
	];
	const [x, y, z] = all[face];
	return new Vector3(x, y, z).normalize();
}

function paint(face: number, size: number): Float32Array {
	const data = new Float32Array(size * size * 4);
	for (let j = 0; j < size; j++)
		for (let i = 0; i < size; i++) {
			const color = radiance(toward(face, ((i + 0.5) / size) * 2 - 1, ((j + 0.5) / size) * 2 - 1));
			data.set([...color, 1], (j * size + i) * 4);
		}
	return data;
}

export async function lightStudio(scene: Scene, size = 128) {
	const faces = [0, 1, 2, 3, 4, 5].map((face) => paint(face, size));
	const halves = faces.map((face) => Uint16Array.from(face, (value) => ToHalfFloat(value)));
	const cube = new RawCubeTexture(
		scene,
		halves,
		size,
		Constants.TEXTUREFORMAT_RGBA,
		Constants.TEXTURETYPE_HALF_FLOAT,
		true,
		false,
		Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
	);
	cube.gammaSpace = false;
	const [right, left, up, down, front, back] = faces;
	cube.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
		...{ right, left, up, down, front, back, size },
		format: Constants.TEXTUREFORMAT_RGBA,
		type: Constants.TEXTURETYPE_FLOAT,
		gammaSpace: false,
	});
	await new HDRFiltering(scene.getEngine()).prefilter(cube);
	scene.environmentTexture = cube;
	scene.environmentIntensity = 0.68;
}
