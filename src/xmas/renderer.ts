// Draws one frame of the globe: sky, village, points (snow, sparks, lanterns), glass.
import { program, vertexArray } from '../greetings/webgl.ts';
import { createFrame, type Quality } from './gl.ts';
import { GLOBE_R, houseSpots } from './layout.ts';
import type { Mat4, Vec3 } from '../greetings/mat.ts';
import { FLOATS } from './mesh.ts';
import { buildScene } from './scene.ts';
import {
	GLASS_FRAG,
	GLASS_VERT,
	MESH_FRAG,
	MESH_VERT,
	POINT_FRAG,
	POINT_VERT,
	QUAD_VERT,
	SKY_FRAG,
} from './shaders.ts';

export interface FrameState {
	viewProj: Mat4;
	eye: Vec3;
	yaw: number;
	/** how far the globe is tipped over, radians */
	tilt: number;
	/** 1 = still hidden in the village */
	eggs: Float32Array;
	/** tan(fovY / 2), for point sizes */
	tanHalf: number;
	time: number;
	/** 0..1 per house */
	lit: Float32Array;
	/** share of the tree's bulbs that glow, 0..1 */
	tree: number;
	star: number;
	/** 0 = power cut, 1 = normal */
	power: number;
	hop: readonly [house: number, height: number];
	disco: readonly [house: number, amount: number];
	spin: number;
	/** x y z size, r g b a (premultiplied) per point */
	points: Float32Array;
	pointCount: number;
}

function sphere(radius: number): Float32Array {
	const [rows, cols] = [40, 64];
	const at = (i: number, j: number) => {
		const [t, a] = [(i / rows) * Math.PI, (j / cols) * Math.PI * 2];
		return [
			radius * Math.sin(t) * Math.sin(a),
			radius * Math.cos(t),
			radius * Math.sin(t) * Math.cos(a),
		];
	};
	const out: number[] = [];
	for (let i = 0; i < rows; i++)
		for (let j = 0; j < cols; j++) {
			const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
			out.push(...a, ...b, ...c, ...a, ...c, ...d);
		}
	return new Float32Array(out);
}

export function createRenderer(canvas: HTMLCanvasElement) {
	const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false });
	if (!gl) return null;
	const frame = createFrame(gl, canvas);
	const sky = program(gl, QUAD_VERT, SKY_FRAG);
	const mesh = program(gl, MESH_VERT, MESH_FRAG);
	const point = program(gl, POINT_VERT, POINT_FRAG);
	const glass = program(gl, GLASS_VERT, GLASS_FRAG);
	const sceneData = buildScene();
	const sceneVao = vertexArray(gl, [3, 3, 3, 3], sceneData).vao;
	const glassData = sphere(GLOBE_R);
	const glassVao = vertexArray(gl, [3], glassData).vao;
	const points = vertexArray(gl, [4, 4], null);
	const lamps = new Float32Array(houseSpots().flatMap((s) => [s.x, s.y + 0.35, s.z]));

	function drawSky(s: FrameState) {
		gl!.useProgram(sky.p);
		gl!.uniform2f(sky.loc('uSize'), ...frame.size);
		gl!.uniform1f(sky.loc('uYaw'), s.yaw);
		gl!.uniform1f(sky.loc('uTilt'), s.tilt);
		gl!.uniform1f(sky.loc('uTime'), s.time);
		gl!.uniform1f(sky.loc('uStar'), s.star);
		gl!.bindVertexArray(frame.quad);
		gl!.drawArrays(gl!.TRIANGLES, 0, 3);
	}

	function drawVillage(s: FrameState) {
		gl!.enable(gl!.DEPTH_TEST);
		gl!.useProgram(mesh.p);
		gl!.uniformMatrix4fv(mesh.loc('uViewProj'), false, new Float32Array(s.viewProj));
		gl!.uniform3fv(mesh.loc('uHouse[0]'), lamps);
		gl!.uniform1fv(mesh.loc('uLit[0]'), s.lit);
		gl!.uniform1fv(mesh.loc('uEgg[0]'), s.eggs);
		gl!.uniform3f(mesh.loc('uEye'), ...s.eye);
		gl!.uniform2f(mesh.loc('uHop'), ...s.hop);
		gl!.uniform2f(mesh.loc('uDisco'), ...s.disco);
		gl!.uniform1f(mesh.loc('uSpin'), s.spin);
		gl!.uniform1f(mesh.loc('uYaw'), s.yaw);
		gl!.uniform1f(mesh.loc('uTree'), s.tree);
		gl!.uniform1f(mesh.loc('uStar'), s.star);
		gl!.uniform1f(mesh.loc('uDark'), s.power);
		gl!.uniform1f(mesh.loc('uTime'), s.time);
		gl!.bindVertexArray(sceneVao);
		gl!.drawArrays(gl!.TRIANGLES, 0, sceneData.length / FLOATS);
	}

	function drawPoints(s: FrameState) {
		gl!.useProgram(point.p);
		gl!.uniformMatrix4fv(point.loc('uViewProj'), false, new Float32Array(s.viewProj));
		gl!.uniform1f(point.loc('uScale'), frame.size[1] / s.tanHalf / 2);
		gl!.bindBuffer(gl!.ARRAY_BUFFER, points.buffer);
		gl!.bufferData(gl!.ARRAY_BUFFER, s.points, gl!.DYNAMIC_DRAW, 0, s.pointCount * 8);
		gl!.bindVertexArray(points.vao);
		gl!.drawArrays(gl!.POINTS, 0, s.pointCount);
	}

	function drawGlass(s: FrameState) {
		gl!.useProgram(glass.p);
		gl!.uniformMatrix4fv(glass.loc('uViewProj'), false, new Float32Array(s.viewProj));
		gl!.uniform3f(glass.loc('uEye'), ...s.eye);
		gl!.uniform3f(glass.loc('uRight'), Math.cos(s.yaw), 0, -Math.sin(s.yaw));
		gl!.uniform1f(glass.loc('uStar'), s.star);
		gl!.bindVertexArray(glassVao);
		gl!.drawArrays(gl!.TRIANGLES, 0, glassData.length / 3);
	}

	return {
		scene: sceneData,
		draw(s: FrameState, quality: Quality) {
			frame.begin(quality);
			drawSky(s);
			drawVillage(s);
			gl.enable(gl.BLEND);
			gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			gl.depthMask(false);
			drawPoints(s);
			drawGlass(s);
			gl.depthMask(true);
			gl.disable(gl.BLEND);
			gl.disable(gl.DEPTH_TEST);
			frame.end(quality);
		},
	};
}
