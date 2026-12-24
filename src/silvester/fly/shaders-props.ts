// Everything between the houses: plane, boats, cars, umbrellas, trees and landmarks as small
// colored meshes, palms with leaves computed in the vertex shader, and the billboards.
import { HEAD, LIGHT } from './shaders-light.ts';

/** glow < 0 marks painted parts that take the color of the instance; below -1.5 they glow, too */
export const PROP_VERT = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 iAt;
layout(location = 4) in vec4 iLook;
uniform mat4 uViewProj, uModel;
uniform float uFlip;
out vec3 vPos, vNormal, vColor;
out float vGlow;
void main() {
	float s = sin(iAt.w), c = cos(iAt.w);
	mat3 turn = mat3(c, 0, s, 0, 1, 0, -s, 0, c);
	vPos = (uModel * vec4(turn * aPos * iLook.x + iAt.xyz, 1)).xyz;
	vNormal = mat3(uModel) * turn * aNormal;
	vColor = aColor.a < 0. ? iLook.yzw : aColor.rgb;
	vGlow = aColor.a < -1.5 ? -aColor.a : max(0., aColor.a);
	gl_Position = uViewProj * vec4(vPos.x, vPos.y * uFlip, vPos.z, 1);
}`;

export const PROP_FRAG = `${HEAD}
in vec3 vPos, vNormal, vColor;
in float vGlow;
uniform float uGloss;
out vec4 o;
${LIGHT}
void main() {
	vec3 n = normalize(vNormal), v = normalize(vPos - uEye);
	if (dot(n, v) > 0.) n = -n;
	float shade = shadow(vPos, n);
	vec3 c = lit(vColor, n, vPos, shade) + vColor * vGlow * mix(.35, 1., uNight);
	vec3 r = reflect(v, n);
	float f = uGloss * (.05 + .95 * pow(1. - max(0., dot(-v, n)), 4.));
	c += air(normalize(vec3(r.x, abs(r.y), r.z))) * f;
	c += uSunColor * pow(max(0., dot(r, uSun)), 120.) * uGloss * 1.6 * shade;
	o = vec4(haze(c, vPos), 1);
}`;

/** aLeaf: angle (or side of the trunk), way along it 0..1, across -1..1, 1 = leaf */
export const PALM_VERT = `${HEAD}
layout(location = 0) in vec4 aLeaf;
layout(location = 1) in vec4 iAt;
uniform mat4 uViewProj;
uniform float uFlip, uTime;
out vec3 vPos, vNormal;
out vec3 vLeaf;
flat out float vSeed;
void main() {
	float h = iAt.z, seed = iAt.w;
	vec2 lean = vec2(cos(seed * 40.), sin(seed * 40.)) * h * .13;
	float wind = sin(uTime * 1.3 + iAt.x * .05 + iAt.y * .03) * .5 + .5;
	vec3 top = vec3(lean.x, h, lean.y) + vec3(.25, 0, .1) * wind;
	vec3 p, n;
	if (aLeaf.w < .5) {
		float t = aLeaf.y, r = mix(.3, .16, t) + .22 * exp(-t * 14.);
		vec3 side = vec3(cos(aLeaf.x), 0, sin(aLeaf.x));
		p = vec3(top.x * t * t, h * t, top.z * t * t) + side * r;
		n = side;
	} else {
		float a = aLeaf.x + seed * 6.28, t = aLeaf.y;
		float young = fract(aLeaf.x * 1.91);
		float len = 3.7 + 1.1 * fract(aLeaf.x * 7.3 + seed);
		vec3 out_ = vec3(cos(a), 0, sin(a)), side = vec3(-out_.z, 0, out_.x);
		float sway = sin(uTime * 2.1 + aLeaf.x * 5. + seed * 30.) * .16 * t;
		float up = mix(.25, 1.5, young) * t - mix(3.1, 2.2, young) * t * t + sway;
		float w = .62 * sin(3.1416 * min(1., t * .86 + .1));
		p = top + out_ * len * t * (1. - .12 * t) + vec3(0, up, 0) + side * aLeaf.z * w - vec3(0, abs(aLeaf.z) * w * .55, 0);
		n = normalize(vec3(0, 1, 0) + side * aLeaf.z * .7 + out_ * t * .7);
	}
	vPos = p + vec3(iAt.x, 0, iAt.y);
	vNormal = n;
	vLeaf = aLeaf.yzw;
	vSeed = seed;
	gl_Position = uViewProj * vec4(vPos.x, vPos.y * uFlip, vPos.z, 1);
}`;

export const PALM_FRAG = `${HEAD}
in vec3 vPos, vNormal, vLeaf;
flat in float vSeed;
out vec4 o;
${LIGHT}
void main() {
	vec3 n = normalize(vNormal), a;
	float px = fwidth(vLeaf.x) * 26.;
	if (vLeaf.z > .5) {
		float cut = fract(vLeaf.x * 26. - abs(vLeaf.y) * 2.2);
		if (px < .6 && cut > 1.02 - .5 * abs(vLeaf.y) && abs(vLeaf.y) > .1) discard;
		a = mix(vec3(.07, .16, .035), vec3(.24, .3, .07), vLeaf.x * .7 + vSeed * .3);
	} else a = vec3(.36, .28, .2) * (.7 + .3 * step(.3, fract(vPos.y * 2.2)));
	float shade = shadow(vPos, n);
	vec3 c = lit(a, n, vPos, shade);
	// the sun shines through the leaves
	vec3 v = normalize(vPos - uEye);
	if (vLeaf.z > .5) c += a * uSunColor * vec3(1.1, 1., .4) * (.25 + .75 * pow(max(0., dot(v, uSun)), 3.)) * shade * .55;
	c += a * vec3(1., .5, .2) * uNight * 1.4 * exp(-vPos.y * .12);
	o = vec4(haze(c, vPos), 1);
}`;

export const SIGN_VERT = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj, uModel;
uniform float uFlip;
out vec3 vPos, vNormal;
out vec2 vUv;
void main() {
	vPos = (uModel * vec4(aPos, 1)).xyz;
	vNormal = mat3(uModel) * aNormal;
	vUv = aUv;
	gl_Position = uViewProj * vec4(vPos.x, vPos.y * uFlip, vPos.z, 1);
}`;

export const SIGN_FRAG = `${HEAD}
in vec3 vPos, vNormal;
in vec2 vUv;
uniform sampler2D uSigns;
out vec4 o;
${LIGHT}
void main() {
	vec3 n = normalize(vNormal);
	vec3 a = pow(texture(uSigns, vUv).rgb, vec3(2.2));
	vec3 c = lit(a, n, vPos, shadow(vPos, n)) + a * (.12 + uNight * 1.5);
	o = vec4(haze(c, vPos), 1);
}`;
