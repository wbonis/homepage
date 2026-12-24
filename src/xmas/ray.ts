// What is under the finger: a ray against every triangle of the scene. Runs once per tap.
import type { Vec3 } from '../greetings/mat.ts';
import { FLOATS } from './mesh.ts';

export interface Hit {
	/** in units of `dir` */
	t: number;
	kind: number;
	/** house or egg number, -1 = none */
	id: number;
}

/** Möller-Trumbore, both sides; `skip` leaves out a kind of thing. */
export function castRay(mesh: Float32Array, from: Vec3, dir: Vec3, skip = -1): Hit | null {
	let best: Hit | null = null;
	const [ox, oy, oz] = from;
	const [dx, dy, dz] = dir;
	for (let i = 0; i < mesh.length; i += FLOATS * 3) {
		if (mesh[i + 9] === skip) continue;
		const [ax, ay, az] = [mesh[i], mesh[i + 1], mesh[i + 2]];
		const [j, k] = [i + FLOATS, i + FLOATS * 2];
		const [ux, uy, uz] = [mesh[j] - ax, mesh[j + 1] - ay, mesh[j + 2] - az];
		const [vx, vy, vz] = [mesh[k] - ax, mesh[k + 1] - ay, mesh[k + 2] - az];
		const [px, py, pz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
		const det = ux * px + uy * py + uz * pz;
		if (Math.abs(det) < 1e-9) continue;
		const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
		const a = (sx * px + sy * py + sz * pz) / det;
		if (a < 0 || a > 1) continue;
		const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
		const b = (dx * qx + dy * qy + dz * qz) / det;
		if (b < 0 || a + b > 1) continue;
		const t = (vx * qx + vy * qy + vz * qz) / det;
		if (t > 1e-4 && (!best || t < best.t)) best = { t, kind: mesh[i + 9], id: mesh[i + 10] };
	}
	return best;
}
