import '@fontsource/inter/latin-600.css';
import './silvester2026.css';
import '@babylonjs/core/Culling/ray.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent.js';
import '@babylonjs/core/Physics/v2/physicsEngineComponent.js';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js';
import HavokPhysics from '@babylonjs/havok';
import havokUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import { yearAt } from './machine/course.ts';
import { createMachine, type Step } from './machine/machine.ts';
import { createPlay, THROWN, type Play } from './machine/play.ts';
import { createActs, pace } from './show/acts.ts';
import { createCamera } from './show/camera.ts';
import { createFinale } from './show/finale.ts';
import { createLanterns } from './show/lanterns.ts';
import { createRoam, isMoveKey } from './show/roam.ts';
import { createSound } from './show/sound.ts';
import { createSparks } from './show/sparks.ts';
import { createBackdrop } from './stage/backdrop.ts';
import { createLook, type LookMaker } from './stage/look.ts';
import { lightStudio } from './stage/studio.ts';
import { createProps } from './stage/props.ts';
import { createLens, createLights, createStage } from './stage/stage.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const photos = Object.values(
	import.meta.glob<string>(
		[
			'../silvester/fotos/silvester-*.webp',
			// small or cropped copies of others
			'!../silvester/fotos/silvester-{poly*,wish06,wish08,wish11}.webp',
		],
		{ eager: true, query: '?url', import: 'default' },
	),
);

/** Seconds after the crash */
const NEW_YEAR = 2.6;
const GREETING = 9.5;

function dressBalls(scene: Scene, look: LookMaker, play: Play) {
	const colors = ['#ff5fa8', '#ffb02e', '#38b6ff', '#5dff9e'];
	return play.balls.map(({ node }, i) => {
		const ball = MeshBuilder.CreateSphere(`thrown${i}`, { diameter: THROWN * 2 }, scene);
		ball.material = look(`thrown${i}`, {
			color: '#ffffff',
			metal: 1,
			rough: 0.1,
			glow: colors[i % colors.length],
			power: 1.1,
		});
		ball.parent = node;
		return ball;
	});
}

async function start() {
	const canvas = $<HTMLCanvasElement>('stage');
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const phone = matchMedia('(pointer: coarse)').matches;
	const { engine, scene } = createStage(canvas);
	engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, phone ? 1.6 : 2));
	const havok = await HavokPhysics({ locateFile: () => havokUrl });
	scene.enablePhysics(new Vector3(0, -14, 0), new HavokPlugin(true, havok));
	scene.physicsEnabled = false; // the machine moves the world on by itself
	const sound = createSound();
	const machine = createMachine(scene, (step) => {
		operator.cut(step);
		document.body.dataset.step = step;
		acts.enter(step);
	});
	const look = createLook(scene);
	await lightStudio(scene);
	const { ground } = createBackdrop(scene, look, phone ? 0.4 : 0.6);
	const props = createProps(scene, look, machine, photos);
	const operator = createCamera(scene, machine, canvas);
	const lights = createLights(scene, props.meshes, ground.mesh, phone ? 1024 : 2048);
	const lens = createLens(scene, operator.camera, !phone);
	const sparks = createSparks(scene, phone ? 420 : 900);
	const finale = createFinale(scene, look, sparks, () => {
		sound.bang();
		lights.flash(new Color3(0.6 + Math.random() * 0.4, 0.5, 0.4 + Math.random() * 0.6), 26000);
	});
	const lanterns = createLanterns(scene, look, finale.base, props.prints);
	const roam = createRoam(operator.camera, $('stick'));
	const acts = createActs({
		machine,
		props,
		sound,
		sparks,
		lights,
		operator,
		calm,
		countdown: $('countdown'),
	});
	const play = createPlay(machine, (strength) => strength > 4 && sound.click(Math.floor(strength)));
	const balls = dressBalls(scene, look, play);
	const mirrored = ground.mirror.renderList!;
	mirrored.push(...props.meshes, ...finale.meshes, ...lanterns.meshes, ...balls, sparks.mesh);

	let clock = 0;
	const greeted = () => Boolean(document.body.dataset.greeting);

	function celebrate() {
		if (machine.step !== 'crash') return;
		if (!finale.running && machine.since > NEW_YEAR) {
			finale.start();
			props.clearView();
		}
		if (greeted() || machine.since < GREETING) return;
		document.body.dataset.greeting = '1';
		operator.cut('free');
		lanterns.start();
	}

	/** The visitor takes the camera */
	function takeOver() {
		if (!greeted() || roam.on) return;
		document.body.dataset.roam = '1';
		mirrored.push(...finale.loosen(play));
		props.showLane(true);
		lens.lighter();
		roam.begin();
	}

	function film(dt: number) {
		if (roam.on) {
			roam.update(dt);
			lights.follow(operator.camera.position.add(roam.ahead().scale(22)), dt);
			return;
		}
		operator.update(dt, input.holding());
		const old = machine.step === 'swing' || machine.step === 'crash';
		lights.follow(old ? new Vector3(yearAt[0], 5, yearAt[2]) : operator.target, dt);
		const sharp = machine.step === 'crash' ? finale.base : operator.target;
		lens.focus(Vector3.Distance(operator.camera.position, sharp));
	}

	/** The old year glows until it is broken */
	const ember = () =>
		machine.step === 'crash' ? 0.35 - machine.since * 0.2 : 0.28 + 0.1 * Math.sin(clock * 3);

	engine.runRenderLoop(() => {
		const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
		clock += dt;
		machine.update(dt * pace(machine));
		acts.update(dt);
		celebrate();
		finale.update(dt);
		lanterns.update(dt);
		if (finale.running) machine.hoist(dt);
		for (const at of play.update(dt)) finale.rocket(at);
		sparks.update(dt);
		props.dimOldYear(Math.max(0, ember()));
		props.update();
		lights.disco(
			machine.disco.node.position,
			clock,
			machine.step === 'swing' || machine.step === 'crash',
		);
		film(dt);
		scene.render();
	});
	addEventListener('resize', () => engine.resize());

	const input = bindInput(canvas, {
		tap(x, y) {
			sound.audio.unlock();
			if (machine.step === 'ready') return machine.pop();
			if (!greeted()) return;
			takeOver();
			const ray = scene.createPickingRay(x, y, null, operator.camera);
			play.throwBall(ray.origin, ray.direction);
			sound.throwBall();
		},
		drag(dx, dy) {
			takeOver();
			if (roam.on) roam.look(dx, dy);
			else operator.drag(dx, dy);
		},
		zoom: (factor) => operator.zoom(factor),
		fly: takeOver,
	});
	$('stick').addEventListener('pointerdown', takeOver);
	bindButtons(sound);
	await scene.whenReadyAsync();
	document.body.dataset.step = 'ready';
}

interface Controls {
	tap(x: number, y: number): void;
	drag(dx: number, dy: number): void;
	zoom(factor: number): void;
	fly(): void;
}

function bindInput(canvas: HTMLCanvasElement, controls: Controls) {
	let from: { x: number; y: number; moved: number } | undefined;
	canvas.addEventListener('pointerdown', (e) => {
		from = { x: e.clientX, y: e.clientY, moved: 0 };
		canvas.setPointerCapture(e.pointerId);
	});
	canvas.addEventListener('pointermove', (e) => {
		if (!from || !canvas.hasPointerCapture(e.pointerId)) return;
		const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
		from = { x: e.clientX, y: e.clientY, moved: from.moved + Math.abs(dx) + Math.abs(dy) };
		if (from.moved > 8) controls.drag(dx, dy);
	});
	canvas.addEventListener('pointerup', (e) => {
		if (from && from.moved <= 8) controls.tap(e.offsetX, e.offsetY);
		from = undefined;
	});
	canvas.addEventListener('pointercancel', () => (from = undefined));
	canvas.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault();
			controls.zoom(Math.exp(e.deltaY * 0.001));
		},
		{ passive: false },
	);
	addEventListener('keydown', (e) => {
		if (isMoveKey(e.code)) controls.fly();
		const press = e.code === 'Space' || e.code === 'Enter';
		if (!press || e.repeat || e.target instanceof HTMLButtonElement) return;
		controls.tap(canvas.clientWidth / 2, canvas.clientHeight / 2);
	});
	return { holding: () => Boolean(from) };
}

function bindButtons(sound: ReturnType<typeof createSound>) {
	const mute = $('mute');
	const show = () => mute.setAttribute('aria-pressed', String(!sound.audio.on));
	mute.addEventListener('click', () => {
		sound.audio.toggle();
		show();
	});
	show();
	$('again').addEventListener('click', () => location.reload());
}

start().catch((err: unknown) => {
	document.body.dataset.step = 'failed';
	reportError(err);
});
