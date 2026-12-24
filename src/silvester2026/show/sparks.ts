// Fireworks. Every spark is a formula of its birth and the time, worked out on the graphics card:
// tens of thousands with tails cost next to nothing.
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';

/** Bursts that can burn at the same time */
const SLOTS = 28;
const TAIL = 7;

export type Kind = 'peony' | 'willow' | 'ring' | 'palm' | 'fountain';
const KINDS: readonly Kind[] = ['peony', 'willow', 'ring', 'palm', 'fountain'];

ShaderStore.ShadersStore.sparksVertexShader = `
precision highp float;
attribute vec3 position; // random numbers of the spark
attribute vec2 uv;       // slot, place in the tail (0 head .. 1)
uniform mat4 viewProjection;
uniform float time, pixels;
uniform vec4 origin[${SLOTS}]; // place, birth
uniform vec4 shape[${SLOTS}];  // kind, reach, life, seed
uniform vec4 tint[${SLOTS}];   // color, second color mix
varying vec4 color;
vec3 ball(vec2 r) { float z = r.x * 2. - 1.; float a = r.y * 6.28318; return vec3(sqrt(1. - z * z) * vec2(cos(a), sin(a)), z); }
void main() {
	int s = int(uv.x + .5);
	vec4 o = origin[s], k = shape[s];
	float age = time - o.w - uv.y * (k.x == 1. ? .55 : .26);
	float life = k.z * (.7 + .3 * position.z);
	gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; color = vec4(0.);
	if (age < 0. || age > life || k.z == 0.) return;
	vec3 r = fract(position + k.w);
	vec3 dir = ball(r.xy);
	float speed = k.y * (.82 + .18 * r.z), drag = 1.5, fall = 5.;
	if (k.x == 1.) { fall = 6.5; drag = 1.2; }
	if (k.x == 2.) { float a = r.x * 6.28318; vec3 e = vec3(cos(a), sin(a), 0.); float t = k.w * 9.; dir = vec3(e.x * cos(t), e.y, e.x * sin(t)); speed = k.y; }
	if (k.x == 3.) { float a = floor(r.x * 9.) / 9. * 6.28318; dir = normalize(vec3(cos(a), .55 + .2 * r.y, sin(a)) + .06 * dir); }
	if (k.x == 4.) { age = mod(age + r.x * 1.6, 1.6) ; dir = normalize(vec3(dir.x * .16, 1., dir.z * .16)); life = 1.6; drag = .5; fall = 11.; if (time - o.w > k.z - .4) return; }
	vec3 p = o.xyz + dir * speed * (1. - exp(-drag * age)) / drag - vec3(0., fall * (age - (1. - exp(-drag * age)) / drag) / drag, 0.);
	if (p.y < .05) return;
	float left = 1. - age / life;
	vec3 hot = mix(tint[s].rgb, vec3(1., .72, .32), tint[s].a * smoothstep(.75, .2, left));
	hot = mix(hot, vec3(1., .95, .85), smoothstep(.22, 0., age) * .9);
	float twinkle = left < .4 ? .35 + .65 * step(.5, fract(r.z * 17. + time * 9.)) : 1.;
	color = vec4(hot * (3.4 * left * left + .25) * twinkle * (1. - uv.y * .9) * (k.x == 4. ? .22 : clamp(k.y / 18., .05, 1.)), 1.);
	gl_Position = viewProjection * vec4(p, 1.);
	gl_PointSize = clamp(pixels * clamp(k.y / 11., .4, 1.) * (1. - uv.y * .55) / gl_Position.w, 1., 26.);
}`;
ShaderStore.ShadersStore.sparksFragmentShader = `
precision highp float;
varying vec4 color;
void main() {
	float d = length(gl_PointCoord - .5) * 2.;
	float a = exp(-d * d * 4.5) * step(d, 1.);
	gl_FragColor = vec4(color.rgb * a, a);
}`;

function cloud(scene: Scene, perSlot: number) {
	const n = SLOTS * perSlot * TAIL;
	const positions = new Float32Array(n * 3);
	const uvs = new Float32Array(n * 2);
	let i = 0;
	for (let slot = 0; slot < SLOTS; slot++)
		for (let k = 0; k < perSlot; k++) {
			const seed = [Math.random(), Math.random(), Math.random()];
			for (let t = 0; t < TAIL; t++, i++) {
				positions.set(seed, i * 3);
				uvs.set([slot, t / TAIL], i * 2);
			}
		}
	const mesh = new Mesh('sparks', scene);
	const data = new VertexData();
	data.positions = positions;
	data.uvs = uvs;
	data.indices = Uint32Array.from({ length: n }, (_, k) => k);
	data.applyToMesh(mesh);
	mesh.alwaysSelectAsActiveMesh = true;
	mesh.isPickable = false;
	return mesh;
}

export interface Burst {
	at: Vector3;
	kind: Kind;
	color: readonly [number, number, number];
	reach: number;
	life: number;
	/** Seconds from now */
	delay?: number;
}

export function createSparks(scene: Scene, perSlot: number) {
	const mesh = cloud(scene, perSlot);
	const m = new ShaderMaterial('sparks', scene, 'sparks', {
		attributes: [VertexBuffer.PositionKind, VertexBuffer.UVKind],
		uniforms: ['viewProjection', 'time', 'pixels', 'origin', 'shape', 'tint'],
		needAlphaBlending: true,
	});
	m.alphaMode = Constants.ALPHA_ONEONE;
	m.disableDepthWrite = true;
	m.pointsCloud = true;
	m.backFaceCulling = false;
	mesh.material = m;
	const [origin, shape, tint] = [0, 1, 2].map(() => new Array<number>(SLOTS * 4).fill(0));
	let slot = 0;
	let now = 0;
	const put = (list: number[], values: readonly number[]) =>
		values.forEach((value, i) => (list[slot * 4 + i] = value));
	return {
		mesh,
		burst({ at, kind, color, reach, life, delay = 0 }: Burst) {
			slot = (slot + 1) % SLOTS;
			put(origin, [at.x, at.y, at.z, now + delay]);
			put(shape, [KINDS.indexOf(kind), reach, life, Math.random()]);
			put(tint, [...color, kind === 'willow' ? 1 : 0.5]);
		},
		update(dt: number) {
			now += dt;
			m.setFloat('time', now);
			m.setFloat('pixels', scene.getEngine().getRenderHeight() * 0.62);
			m.setArray4('origin', origin);
			m.setArray4('shape', shape);
			m.setArray4('tint', tint);
		},
	};
}
export type Sparks = ReturnType<typeof createSparks>;
