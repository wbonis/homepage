// Materials, shared by everything on the stage.
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Scene } from '@babylonjs/core/scene.js';

interface Look {
	color: string;
	metal?: number;
	rough?: number;
	glow?: string;
	/** Brightness of the glow; above 1 it blooms */
	power?: number;
	coat?: boolean;
}

export function createLook(scene: Scene) {
	return (name: string, { color, metal = 0, rough = 0.5, glow, power = 1, coat }: Look) => {
		const m = new PBRMaterial(name, scene);
		m.albedoColor = Color3.FromHexString(color).toLinearSpace();
		m.metallic = metal;
		m.maxSimultaneousLights = 5;
		m.roughness = rough;
		if (glow) {
			m.emissiveColor = Color3.FromHexString(glow).toLinearSpace();
			m.emissiveIntensity = power;
		}
		if (coat) {
			m.clearCoat.isEnabled = true;
			m.clearCoat.intensity = 1;
			m.clearCoat.roughness = 0.04;
		}
		return m;
	};
}
export type LookMaker = ReturnType<typeof createLook>;

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

export function painted(scene: Scene, name: string, w: number, h: number, draw: Draw) {
	const texture = new DynamicTexture(name, { width: w, height: h }, scene, true);
	draw(texture.getContext() as unknown as CanvasRenderingContext2D, w, h);
	texture.update();
	texture.anisotropicFilteringLevel = 8;
	return texture;
}

/** Walnut boards */
export const wood: Draw = (ctx, w, h) => {
	ctx.fillStyle = '#4a2a17';
	ctx.fillRect(0, 0, w, h);
	const boards = 7;
	for (let b = 0; b < boards; b++) {
		const y = (b * h) / boards;
		ctx.fillStyle = `rgb(${66 + ((b * 37) % 22)} ${36 + ((b * 23) % 14)} 20)`;
		ctx.fillRect(0, y, w, h / boards);
		for (let i = 0; i < 90; i++) {
			const at = y + Math.random() * (h / boards);
			ctx.strokeStyle = `rgb(${Math.random() < 0.6 ? '25 12 5' : '130 80 45'} / ${0.05 + Math.random() * 0.16})`;
			ctx.lineWidth = 0.5 + Math.random() * 2;
			ctx.beginPath();
			ctx.moveTo(0, at);
			const wave = (Math.random() - 0.5) * 16;
			ctx.bezierCurveTo(w * 0.3, at + wave, w * 0.7, at - wave, w, at);
			ctx.stroke();
		}
		ctx.fillStyle = 'rgb(8 3 1 / 0.9)';
		ctx.fillRect(0, y, w, 2.5);
	}
};
