// Engine, light, shadows and the lens. Quality follows the frame rate.
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { SpotLight } from '@babylonjs/core/Lights/spotLight.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent.js';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { DepthOfFieldEffectBlurLevel } from '@babylonjs/core/PostProcesses/depthOfFieldEffect.js';
import { painted } from './look.ts';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';

export function createStage(canvas: HTMLCanvasElement) {
	const engine = new Engine(canvas, false, { stencil: false, powerPreference: 'high-performance' });
	const scene = new Scene(engine);
	scene.clearColor = new Color4(0.01, 0.01, 0.03, 1);
	scene.skipPointerMovePicking = true;
	scene.fogMode = Scene.FOGMODE_NONE;
	return { engine, scene };
}

/** A follow spot on whatever is moving, and colored light from the sides */
export function createLights(
	scene: Scene,
	casters: readonly AbstractMesh[],
	floor: AbstractMesh,
	size: number,
) {
	const spot = new SpotLight(
		'spot',
		new Vector3(0, 40, 10),
		new Vector3(0, -1, 0),
		0.9,
		1.6,
		scene,
	);
	spot.diffuse = new Color3(1, 0.86, 0.68);
	spot.intensity = 11000;
	spot.specular = new Color3(0.08, 0.07, 0.05);
	spot.excludedMeshes = [floor]; // the wet floor would show the lamp as a blot
	spot.shadowMinZ = 8;
	spot.shadowMaxZ = 90;
	const shadows = new ShadowGenerator(size, spot, true);
	shadows.usePercentageCloserFiltering = true;
	shadows.bias = 0.0006;
	shadows.normalBias = 0.02;
	shadows.darkness = 0.15;
	for (const mesh of casters) shadows.addShadowCaster(mesh, false);
	const cool = new PointLight('cool', new Vector3(0, 16, 0), scene);
	cool.diffuse = new Color3(0.35, 0.55, 1);
	cool.intensity = 1100;
	cool.specular = Color3.Black();
	const warm = new PointLight('warm', new Vector3(0, 10, 0), scene);
	warm.diffuse = new Color3(1, 0.42, 0.3);
	warm.intensity = 900;
	warm.specular = Color3.Black();
	const flash = new PointLight('flash', new Vector3(50, 40, -75), scene);
	flash.intensity = 0;
	flash.specular = Color3.Black();
	const specks = createSpecks(scene);
	const aim = new Vector3(0, 9, 0);
	return {
		flash(color: Color3, strength: number) {
			flash.diffuse = color;
			flash.intensity = strength;
		},
		/** The mirror ball throws its specks as soon as it swings */
		disco(at: Vector3, time: number, on: boolean) {
			specks.position.set(at.x, at.y + 9, at.z + 3);
			specks.direction.set(Math.sin(time * 0.5) * 0.35, -1, Math.cos(time * 0.4) * 0.3 - 0.2);
			specks.intensity += ((on ? 90000 : 0) - specks.intensity) * 0.05;
		},
		follow(target: Vector3, dt: number) {
			Vector3.LerpToRef(aim, target, 1 - Math.exp(-dt * 3), aim);
			spot.position.set(aim.x - 13, aim.y + 34, aim.z + 17);
			spot.setDirectionToTarget(aim);
			cool.position.set(aim.x - 17, aim.y + 9, aim.z - 13);
			warm.position.set(aim.x + 15, aim.y + 4, aim.z + 12);
			flash.intensity *= Math.exp(-dt * 4);
		},
	};
}

/** Light through a mask of holes: the dancing dots of a mirror ball */
function createSpecks(scene: Scene) {
	const light = new SpotLight('specks', Vector3.Zero(), new Vector3(0, -1, 0), 2.5, 0.6, scene);
	light.intensity = 0;
	light.specular = Color3.Black();
	light.projectionTexture = painted(scene, 'specks', 1024, 1024, (ctx, w, h) => {
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, w, h);
		const colors = ['#ffffff', '#ffd9a0', '#9fd0ff', '#ff9ccb'];
		for (let ring = 1; ring < 17; ring++)
			for (let i = 0; i < ring * 5; i++) {
				const a = (i / (ring * 5)) * Math.PI * 2 + ring * 0.7;
				ctx.fillStyle = colors[(i * 7 + ring) % colors.length];
				const [x, y] = [w / 2 + Math.cos(a) * ring * 30, h / 2 + Math.sin(a) * ring * 30];
				ctx.fillRect(x - 4, y - 4, 8, 8);
			}
	});
	return light;
}

export function createLens(scene: Scene, camera: Camera, rich: boolean) {
	const lens = new DefaultRenderingPipeline('lens', true, scene, [camera]);
	lens.samples = rich ? 4 : 2;
	lens.fxaaEnabled = !rich;
	lens.bloomEnabled = true;
	lens.bloomThreshold = 1;
	lens.bloomWeight = 0.42;
	lens.bloomKernel = 72;
	lens.bloomScale = 0.5;
	const image = lens.imageProcessing;
	image.toneMappingEnabled = true;
	image.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
	image.exposure = 1.15;
	image.contrast = 1.12;
	image.vignetteEnabled = true;
	image.vignetteWeight = 2.2;
	image.vignetteColor = new Color4(0, 0, 0, 0);
	if (rich) {
		lens.depthOfFieldEnabled = true;
		lens.depthOfFieldBlurLevel = DepthOfFieldEffectBlurLevel.Low;
		lens.depthOfField.fStop = 2.4;
		lens.depthOfField.focalLength = 170;
		lens.depthOfField.lensSize = 50;
	}
	return {
		focus: (meters: number) => (lens.depthOfField.focusDistance = meters * 1000),
		lighter() {
			lens.depthOfFieldEnabled = false;
		},
	};
}
export type Lights = ReturnType<typeof createLights>;
