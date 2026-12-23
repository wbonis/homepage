// Shaders of the globe. Light: moon and sky plus the glow of every lit house, summed per vertex.
import { EGGS } from './eggs.ts';
import { HOUSES } from './layout.ts';

export const MESH_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec3 aCol;
layout(location = 3) in vec3 aMeta;
uniform mat4 uViewProj;
uniform vec3 uHouse[${HOUSES}];
uniform float uLit[${HOUSES}];
uniform vec2 uHop;
uniform float uSpin;
uniform float uYaw;
uniform float uTree;
uniform float uStar;
uniform float uEgg[${EGGS.length}];
out vec3 vPos;
out vec3 vNor;
out vec3 vCol;
out vec3 vWarm;
flat out vec3 vMeta;
void main() {
	vec3 p = aPos;
	vec3 n = aNor;
	// an egg in the basket is gone from the village
	if (aMeta.x == 7.0 && uEgg[int(aMeta.y + 0.5)] < 0.5) {
		gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
		return;
	}
	if (aMeta.x < 7.0 && aMeta.y >= 0.0 && abs(aMeta.y - uHop.x) < 0.5) p.y += uHop.y;
	if (aMeta.x == 2.0 || aMeta.x == 3.0 || aMeta.x == 6.0) {
		// the star always faces the viewer
		float turn = aMeta.x == 3.0 ? uSpin + uYaw : uSpin;
		float c = cos(turn), s = sin(turn);
		p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
		n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
	}
	vec3 warm = vec3(0.0);
	for (int i = 0; i < ${HOUSES}; i++) {
		vec3 d = uHouse[i] - p;
		float q = dot(d, d);
		warm += vec3(0.62, 0.27, 0.07) * uLit[i] * max(0.25 + dot(n, d) / sqrt(q + 0.01), 0.0) / (0.35 + q * 2.4);
	}
	vec3 t = vec3(0.0, 0.3, 0.0) - p;
	warm += vec3(1.0, 0.66, 0.36) * (uTree * 0.35 + uStar * 0.9) * max(0.35 + dot(n, normalize(t)), 0.0) / (1.0 + dot(t, t) * 0.32);
	warm = warm / (1.0 + warm * 0.55);
	vPos = p;
	vNor = n;
	vCol = aCol;
	vWarm = warm;
	vMeta = aMeta;
	gl_Position = uViewProj * vec4(p, 1.0);
}`;

export const MESH_FRAG = `#version 300 es
precision highp float;
in vec3 vPos;
in vec3 vNor;
in vec3 vCol;
in vec3 vWarm;
flat in vec3 vMeta;
uniform vec3 uEye;
uniform float uLit[${HOUSES}];
uniform float uTime;
uniform float uTree;
uniform float uStar;
uniform float uDark;
uniform vec2 uDisco;
out vec4 o;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 rainbow(float t) { return 0.5 + 0.5 * cos(6.2831 * (t + vec3(0.0, 0.33, 0.67))); }
void main() {
	vec3 n = normalize(vNor);
	vec3 v = normalize(uEye - vPos);
	vec3 moon = normalize(vec3(-0.45, 0.8, 0.5));
	float sun = max(dot(n, moon), 0.0);
	vec3 light = vec3(0.045, 0.075, 0.18) * (0.65 + 0.35 * n.y) + vec3(0.16, 0.24, 0.50) * sun * 0.55;
	light += vWarm * uDark;
	int kind = int(vMeta.x + 0.5);
	vec3 col = vCol * light;
	if (kind == 1) {
		float on = uLit[int(vMeta.y + 0.5)] * uDark;
		float flick = 0.88 + 0.12 * sin(uTime * (5.0 + vMeta.z * 9.0) + vMeta.y * 3.0);
		vec3 tint = abs(vMeta.y - uDisco.x) < 0.5 ? mix(vCol, rainbow(uTime * 1.2 + vMeta.z) * 1.4, uDisco.y) : vCol;
		col = mix(vec3(0.012, 0.02, 0.05) + pow(sun, 3.0) * 0.05, tint * 2.6 * flick, on);
	} else if (kind == 2) {
		float on = smoothstep(vMeta.z - 0.02, vMeta.z + 0.02, uTree) * uDark;
		float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + vMeta.z * 40.0);
		col = mix(vCol * light, vCol * 3.4 * twinkle, on);
	} else if (kind == 3) {
		col = vCol * light * 1.4 + vec3(1.0, 0.78, 0.36) * uStar * uDark * (3.6 + 0.5 * sin(uTime * 3.0));
	} else if (kind == 4) {
		float grain = vMeta.z > 0.5 ? 1.0 : 0.82 + 0.18 * sin(vPos.y * 26.0 + sin(atan(vPos.x, vPos.z) * 9.0) * 1.6);
		vec3 h = normalize(v + moon);
		col = vCol * grain * (light * 1.5 + 0.05) + vec3(0.9, 0.85, 0.8) * pow(max(dot(n, h), 0.0), 40.0) * (0.22 + vMeta.z * 0.6);
		col += vCol * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.3;
	} else if (kind == 5) {
		float g = hash(floor(vPos * 42.0));
		col += vec3(0.8, 0.9, 1.0) * step(0.992, g) * (0.5 + 0.5 * sin(uTime * 2.0 + g * 900.0)) * (0.25 + light);
	}
	if (kind == 7) col = vCol * (light * 1.4 + 0.16) + pow(max(dot(n, normalize(v + moon)), 0.0), 30.0) * 0.5;
	o = vec4(max(col, 0.0), 1.0);
}`;

export const POINT_VERT = `#version 300 es
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec4 aCol;
uniform mat4 uViewProj;
uniform float uScale;
out vec4 vCol;
void main() {
	vCol = aCol;
	gl_Position = uViewProj * vec4(aPos.xyz, 1.0);
	gl_PointSize = max(1.5, aPos.w * uScale / gl_Position.w);
}`;

export const POINT_FRAG = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 o;
void main() {
	float d = length(gl_PointCoord - 0.5) * 2.0;
	float a = 1.0 - smoothstep(0.25, 1.0, d);
	o = vCol * a;
}`;

export const QUAD_VERT = `#version 300 es
layout(location = 0) in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

/** Night sky behind the globe: stars turn with the camera, aurora after the finale. */
export const SKY_FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uYaw;
uniform float uTilt;
uniform float uTime;
uniform float uStar;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
	vec2 uv = gl_FragCoord.xy / uSize;
	vec2 q = (gl_FragCoord.xy - 0.5 * uSize) / min(uSize.x, uSize.y);
	vec3 col = mix(vec3(0.012, 0.015, 0.040), vec3(0.003, 0.006, 0.024), smoothstep(0.0, 0.9, uv.y));
	col += vec3(0.022, 0.034, 0.095) * exp(-dot(q, q) * 3.0);
	vec2 s = vec2(q.x - uYaw * 0.7, q.y + uTilt * 0.7) * 26.0;
	vec2 id = floor(s);
	float h = hash(id);
	vec2 off = vec2(hash(id + 7.0), hash(id + 13.0)) * 0.7 + 0.15;
	float star = smoothstep(0.09, 0.0, length(fract(s) - off)) * step(0.72, h);
	col += vec3(0.8, 0.88, 1.0) * star * (0.35 + 0.35 * sin(uTime * (0.6 + h * 2.0) + h * 60.0)) * smoothstep(0.15, 0.5, uv.y);
	float x = q.x * 2.0 - uYaw * 1.2;
	float wave = 0.30 + 0.09 * sin(x * 2.0 + uTime * 0.25) + 0.05 * sin(x * 5.0 - uTime * 0.4);
	float band = exp(-pow((q.y - wave) * 5.5, 2.0)) * (0.6 + 0.4 * sin(x * 22.0 + sin(uTime * 0.5 + x * 3.0) * 2.0));
	col += mix(vec3(0.05, 0.55, 0.35), vec3(0.35, 0.15, 0.6), smoothstep(0.2, 0.5, q.y)) * band * uStar * 0.5;
	o = vec4(col, 1.0);
}`;

export const GLASS_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
out vec3 vPos;
void main() {
	vPos = aPos;
	gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

/** Premultiplied: bright rim and highlights over an almost clear middle. */
export const GLASS_FRAG = `#version 300 es
precision highp float;
in vec3 vPos;
uniform vec3 uEye;
uniform vec3 uRight;
uniform float uStar;
out vec4 o;
void main() {
	vec3 n = normalize(vPos);
	vec3 v = normalize(uEye - vPos);
	float f = dot(n, v);
	if (f < 0.0) discard;
	float rim = pow(1.0 - f, 3.2);
	vec3 up = normalize(cross(v, uRight));
	vec2 p = vec2(dot(n, uRight), dot(n, up));
	float a = atan(p.y, p.x);
	float r = length(p);
	float arc = smoothstep(0.80, 0.84, r) * smoothstep(0.91, 0.87, r) * smoothstep(1.75, 2.0, a) * smoothstep(2.9, 2.6, a);
	float dot1 = smoothstep(0.075, 0.03, length((p - vec2(-0.46, 0.60)) * vec2(1.0, 1.5)));
	float low = smoothstep(0.88, 0.91, r) * smoothstep(0.955, 0.93, r) * smoothstep(-1.1, -0.9, a) * smoothstep(-0.2, -0.4, a);
	vec3 col = mix(vec3(0.30, 0.45, 0.85), vec3(1.0, 0.75, 0.45), uStar * 0.35) * rim * 0.85;
	col += vec3(0.75, 0.85, 1.0) * (arc * 0.42 + dot1 * 0.5 + low * 0.18);
	o = vec4(col, clamp(rim * 0.35 + arc * 0.2, 0.0, 1.0));
}`;

export const BRIGHT = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uTexel;
out vec4 o;
void main() { o = vec4(max(texture(uSrc, gl_FragCoord.xy * uTexel).rgb - 0.55, 0.0), 1.0); }`;

export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform vec2 uDir;
out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy * uTexel;
	vec3 c = texture(uSrc, uv).rgb * 0.227;
	c += (texture(uSrc, uv + uDir * 1.385).rgb + texture(uSrc, uv - uDir * 1.385).rgb) * 0.316;
	c += (texture(uSrc, uv + uDir * 3.231).rgb + texture(uSrc, uv - uDir * 3.231).rgb) * 0.070;
	o = vec4(c, 1.0);
}`;

export const COMPOSE = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloomA;
uniform sampler2D uBloomB;
uniform vec2 uTexel;
uniform float uBloom;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
	vec2 uv = gl_FragCoord.xy * uTexel;
	vec3 c = texture(uScene, uv).rgb;
	c += (texture(uBloomA, uv).rgb * 0.5 + texture(uBloomB, uv).rgb * 0.9) * uBloom;
	c = vec3(1.0) - exp(-c * 1.7);
	vec2 q = uv - 0.5;
	c *= 1.0 - dot(q, q) * 0.7;
	o = vec4(pow(c, vec3(1.0 / 2.0)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
