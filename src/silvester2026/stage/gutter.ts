// The metal the marbles roll in: a trough with a bright rim on both sides.
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { trough, type Path, type Profile, type Surface } from '../machine/path.ts';

function shell(scene: Scene, name: string, { positions, indices }: Surface, m: PBRMaterial) {
	const mesh = new Mesh(name, scene);
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	const normals: number[] = [];
	VertexData.ComputeNormals(positions, indices, normals);
	data.normals = normals;
	data.applyToMesh(mesh);
	mesh.material = m;
	return mesh;
}

export function gutter(
	scene: Scene,
	name: string,
	path: Path,
	profile: Profile,
	m: PBRMaterial,
	rim: PBRMaterial,
) {
	const inside = trough(path, profile);
	const thick = 0.07;
	const outside = trough(path, { ...profile, radius: profile.radius + thick, sink: thick });
	const row = inside.positions.length / 3 / path.points.length;
	const edges = [0, row - 1].map((k) => {
		const line = path.points.map((_, i) => Vector3.FromArray(inside.positions, (i * row + k) * 3));
		const tube = MeshBuilder.CreateTube(
			`${name}-rim`,
			{ path: line, radius: 0.09, tessellation: 8, cap: Mesh.CAP_ALL },
			scene,
		);
		tube.material = rim;
		return tube;
	});
	return [shell(scene, `${name}-in`, inside, m), shell(scene, `${name}-out`, outside, m), ...edges];
}
