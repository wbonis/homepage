// Bodies for the machine: a node that moves, its shape, and where it started.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js';
import {
	PhysicsMaterialCombineMode,
	type PhysicsMaterial,
} from '@babylonjs/core/Physics/v2/physicsMaterial.js';
import {
	PhysicsShapeBox,
	PhysicsShapeCylinder,
	PhysicsShapeMesh,
	PhysicsShapeSphere,
	type PhysicsShape,
} from '@babylonjs/core/Physics/v2/physicsShape.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Surface, Vec } from './path.ts';

export interface Part {
	node: TransformNode;
	body: PhysicsBody;
	home: { at: Vector3; turn: Quaternion };
}

export const v = (p: Vec) => new Vector3(...p);

/** Feet stand firm on it, however smooth they are */
const GRIP: PhysicsMaterial = {
	friction: 0.9,
	restitution: 0.1,
	frictionCombine: PhysicsMaterialCombineMode.MAXIMUM,
};
const SLIDE: PhysicsMaterial = { friction: 0.5, restitution: 0 };
const NONE = Quaternion.Identity();

interface Spec {
	name: string;
	at: Vector3;
	turn?: Quaternion;
	shape: PhysicsShape;
	/** 0 = never moves */
	mass: number;
	look: PhysicsMaterial;
}

export function createBodies(scene: Scene) {
	const part = ({ name, at, turn = NONE, shape, mass, look }: Spec): Part => {
		const node = new TransformNode(name, scene);
		node.position.copyFrom(at);
		node.rotationQuaternion = turn.clone();
		const motion = mass ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.STATIC;
		const body = new PhysicsBody(node, motion, true, scene);
		shape.material = look;
		body.shape = shape;
		if (mass) body.setMassProperties({ ...body.computeMassProperties(), mass });
		return { node, body, home: { at: at.clone(), turn: turn.clone() } };
	};
	const box = (size: Vec) => new PhysicsShapeBox(Vector3.Zero(), NONE, v(size), scene);

	return {
		part,
		box,
		still: (name: string, at: Vec, size: Vec) =>
			part({ name, at: v(at), shape: box(size), mass: 0, look: GRIP }),
		surface(name: string, { positions, indices }: Surface, at: Vec = [0, 0, 0]) {
			const mesh = new Mesh(name, scene);
			const data = new VertexData();
			data.positions = positions;
			data.indices = indices;
			data.applyToMesh(mesh);
			const shape = new PhysicsShapeMesh(mesh, scene);
			mesh.dispose();
			return part({ name, at: v(at), shape, mass: 0, look: SLIDE });
		},
		ball: (name: string, at: Vec, radius: number, mass: number) =>
			part({
				name,
				at: v(at),
				shape: new PhysicsShapeSphere(Vector3.Zero(), radius, scene),
				mass,
				look: { friction: 0.5, restitution: 0.15 },
			}),
		upright: (name: string, at: Vec, radius: number, height: number, mass: number) => {
			const h = height / 2;
			const [low, high] = [new Vector3(0, -h, 0), new Vector3(0, h, 0)];
			const shape = new PhysicsShapeCylinder(low, high, radius, scene);
			return part({ name, at: v(at), shape, mass, look: { friction: 0.4, restitution: 0.3 } });
		},
	};
}
export type Bodies = ReturnType<typeof createBodies>;
