// Everything that flies besides snow: fireworks, chimney smoke, sky lanterns. All points of a
// frame go into one buffer for the renderer (x y z size, r g b a premultiplied; a = 0 glows).
import type { Vec3 } from '../greetings/mat.ts';
import type { Snow } from './snow.ts';

interface Spark {
	p: Vec3;
	v: Vec3;
	age: number;
	life: number;
	size: number;
	color: Vec3;
	gravity: number;
	/** opacity of smoke; 0 for light */
	cover: number;
}

export interface FlakeLook {
	light: number;
	/** factor */
	size: number;
	/** colorful */
	party: boolean;
}

const MAX_SPARKS = 1400;
const MAX_LANTERNS = 120;
const COLORS: readonly Vec3[] = [
	[1, 0.72, 0.25],
	[1, 0.25, 0.2],
	[0.35, 0.75, 1],
	[0.5, 1, 0.45],
	[1, 0.45, 0.85],
];
const rnd = (spread: number) => (Math.random() - 0.5) * 2 * spread;

export function createSparks(snowCount: number) {
	const buffer = new Float32Array((snowCount + MAX_SPARKS + MAX_LANTERNS) * 8);
	let sparks: Spark[] = [];

	function firework(at: Vec3) {
		const color = COLORS[Math.floor(Math.random() * COLORS.length)];
		const burst = Array.from({ length: 90 }, (): Spark => {
			const [a, u] = [Math.random() * Math.PI * 2, rnd(1)];
			const s = Math.sqrt(1 - u * u);
			const speed = 3.2 + Math.random() * 1.1;
			return {
				p: at,
				v: [Math.cos(a) * s * speed, u * speed, Math.sin(a) * s * speed],
				age: 0,
				life: 1.3 + Math.random() * 0.8,
				size: 0.16,
				color,
				gravity: 1.4,
				cover: 0,
			};
		});
		sparks = [...sparks, ...burst].slice(-MAX_SPARKS);
	}

	function smoke([x, y, z]: Vec3) {
		const puff = Array.from(
			{ length: 16 },
			(_, i): Spark => ({
				p: [x + rnd(0.04), y, z + rnd(0.04)],
				v: [rnd(0.12), 0.35 + Math.random() * 0.3, rnd(0.12)],
				age: -i * 0.12,
				life: 2.2,
				size: 0.3,
				color: [0.1, 0.11, 0.14],
				gravity: -0.05,
				cover: 0.35,
			}),
		);
		sparks = [...sparks, ...puff].slice(-MAX_SPARKS);
	}

	function step(dt: number) {
		for (const s of sparks) {
			s.age += dt;
			if (s.age < 0) continue;
			const drag = Math.exp(-dt * 1.3);
			s.v = [s.v[0] * drag, s.v[1] * drag - s.gravity * dt, s.v[2] * drag];
			s.p = [s.p[0] + s.v[0] * dt, s.p[1] + s.v[1] * dt, s.p[2] + s.v[2] * dt];
		}
		sparks = sparks.filter((s) => s.age < s.life);
	}

	function fill(snow: Snow, lanterns: number, time: number, look: FlakeLook) {
		const { light, party } = look;
		let k = 0;
		const put = (x: number, y: number, z: number, size: number, c: Vec3, a: number) => {
			buffer.set([x, y, z, size, c[0], c[1], c[2], a], k);
			k += 8;
		};
		const flake: Vec3 = [0.42 * light, 0.48 * light, 0.62 * light];
		for (let i = 0; i < snow.count; i++) {
			const j = i * 3;
			const size = (0.055 + (i % 4) * 0.012) * look.size;
			const c = party ? COLORS[i % COLORS.length] : flake;
			put(snow.positions[j], snow.positions[j + 1], snow.positions[j + 2], size, c, 0.75);
		}
		for (const s of sparks) {
			if (s.age < 0) continue;
			const fade = 1 - s.age / s.life;
			const glow = s.cover ? fade * 0.8 : fade * 2.6;
			const size = s.cover ? s.size * (0.5 + s.age * 0.5) : s.size * (0.5 + fade * 0.5);
			const c: Vec3 = [s.color[0] * glow, s.color[1] * glow, s.color[2] * glow];
			put(s.p[0], s.p[1], s.p[2], size, c, s.cover * fade);
		}
		for (let i = 0; i < Math.min(lanterns, MAX_LANTERNS); i++) {
			const a = i * 2.39996 + time * 0.012;
			const r = 9 + ((i * 0.618) % 1) * 6;
			const y = -7 + ((time * (0.22 + (i % 5) * 0.03) + i * 3.7) % 17);
			const f = 1.3 + 0.25 * Math.sin(time * 4 + i);
			const x = Math.sin(a) * r + Math.sin(time * 0.4 + i) * 0.3;
			put(x, y, Math.cos(a) * r, 0.42, [f, f * 0.5, f * 0.14], 0);
		}
		return k / 8;
	}

	return { buffer, firework, smoke, step, fill };
}
