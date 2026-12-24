// Light and air that everything in the flight scene shares: sky, clouds, haze, shadows.
import { NOISE } from '../shaders.ts';

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
`;

export const LIGHT = `
uniform vec3 uEye, uSun, uSunColor, uZenith, uHorizon, uGlow, uAmbient;
uniform float uNight, uHaze, uTime;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowProj;
uniform vec4 uFlash[4];
uniform vec3 uFlashColor[4];
${NOISE}
vec3 air(vec3 d) {
	float up = max(d.y, 0.);
	float side = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * .5 + .5;
	vec3 low = mix(uHorizon, uGlow, pow(side, 5.) * .85);
	vec3 c = mix(low, uZenith, 1. - exp(-up * 4.2));
	float s = max(0., dot(d, uSun));
	return c + uSunColor * (pow(s, 9.) * .07 + pow(s, 90.) * .16);
}
/** Far things fade into the color of the sky behind them. */
vec3 haze(vec3 c, vec3 p) {
	vec3 v = p - uEye;
	float far = length(v);
	float a = 1. - exp(-far * uHaze * exp(-max(0., p.y) * .0022));
	return mix(c, air(normalize(vec3(v.x, max(v.y, 0.) + far * .012, v.z))), a);
}
float shadow(vec3 p, vec3 n) {
	if (uSun.y < .01) return 0.;
	vec4 q = uShadowProj * vec4(p + n * .7, 1);
	vec3 s = q.xyz * .5 + .5;
	vec2 edge = abs(q.xy);
	if (max(edge.x, edge.y) > .98) return 1.;
	float sum = 0., texel = 1. / 2048.;
	for (int i = 0; i < 4; i++) {
		vec2 o = vec2(float(i & 1), float(i >> 1)) * 1.5 - .75;
		sum += texture(uShadow, vec3(s.xy + o * texel, s.z - .0008));
	}
	return mix(sum * .25, 1., smoothstep(.82, .98, max(edge.x, edge.y)));
}
vec3 flashes(vec3 p, vec3 n) {
	vec3 sum = vec3(0);
	for (int i = 0; i < 4; i++) {
		vec3 v = uFlash[i].xyz - p;
		float d2 = dot(v, v);
		sum += uFlashColor[i] * uFlash[i].w * (.35 + .65 * max(0., dot(n, v) / sqrt(d2 + 1.))) * 9000. / (d2 + 9000.);
	}
	return sum;
}
/** Matte surface in sun, sky light and light thrown back by the ground */
vec3 lit(vec3 albedo, vec3 n, vec3 p, float shade) {
	float sun = max(0., dot(n, uSun)) * shade;
	vec3 sky = uAmbient * (.62 + .38 * n.y) + uHorizon * .16 * (1. - abs(n.y));
	vec3 bounce = uSunColor * vec3(1., .85, .65) * .05 * max(0., .5 - n.y * .5) * max(0., uSun.y + .15);
	return albedo * (uSunColor * sun + sky + bounce + flashes(p, n) * .8);
}`;

export const CLOUDS = `
vec3 towers(vec3 d, vec3 base, float a) {
	float top = .035 + .2 * pow(fbm(vec2(a * 1.9 + 3., 4.)), 1.6);
	float puff = fbm(vec2(a * 8., d.y * 24. - uTime * .006));
	float edge = top * (.45 + 1.1 * puff) - d.y;
	float body = smoothstep(0., .022, edge);
	if (body < .01) return base;
	vec2 toSun = vec2(sign(dot(vec2(-d.z, d.x), uSun.xz)) * .09, .1);
	float relief = puff - fbm(vec2(a * 8., d.y * 24. - uTime * .006) + toSun * 2.4);
	float side = dot(normalize(d.xz), normalize(uSun.xz)) * .5 + .5;
	vec3 shade = mix(uZenith * 1.3 + uAmbient * .35, uHorizon, .45);
	vec3 bright = mix(uHorizon * 1.15, uSunColor * .36 + uAmbient * .6, .55 + .3 * side);
	vec3 c = mix(shade, bright, clamp(.42 + relief * 3.4 + d.y * 1.6, 0., 1.));
	c += uGlow * .5 * pow(side, 12.) * smoothstep(.05, 0., edge);
	return mix(base, mix(c, air(d), .3 + .4 * exp(-d.y * 24.)), body);
}
vec3 clouds(vec3 d, vec3 base) {
	if (d.y < 0.) return base;
	// thin ones high above
	vec2 q = d.xz / (d.y + .16) * vec2(1.1, 2.3) + uTime * .003;
	float n = fbm(q + fbm(q * .7) * 1.4);
	float thin = smoothstep(.46, .82, n) * smoothstep(.04, .3, d.y);
	vec3 c = mix(base, uHorizon * .75 + uSunColor * .16 + uAmbient * .2, thin * .62);
	// two unrolled horizons, so there is no seam
	float w = smoothstep(-.25, .25, d.x);
	vec3 east = w > 0. ? towers(d, c, atan(d.z, d.x)) : c;
	vec3 west = w < 1. ? towers(d, c, atan(-d.z, -d.x) + 9.) : c;
	return mix(west, east, w);
}`;

export const SKY_FRAG = `${HEAD}
uniform vec2 uSize;
uniform vec3 uRight, uUp, uForward;
uniform float uTan;
out vec4 o;
${LIGHT}
${CLOUDS}
void main() {
	vec2 q = (gl_FragCoord.xy / uSize * 2. - 1.) * uTan * vec2(uSize.x / uSize.y, 1.);
	vec3 d = normalize(uForward + uRight * q.x + uUp * q.y);
	vec3 c = air(d);
	float s = dot(d, uSun);
	c += uSunColor * 7. * smoothstep(.99955, .9997, s);
	if (uNight > .5) {
		vec3 id = floor(d * 420.);
		float star = step(.9988, hash(id.xy + id.z * 7.)) * smoothstep(.75, .1, length(fract(d * 420.) - .5));
		c += star * (uNight - .5) * 1.3 * smoothstep(.05, .4, d.y) * (.6 + .4 * sin(uTime * 3. + id.x));
	}
	c = clouds(d, c);
	for (int i = 0; i < 4; i++) {
		vec3 v = normalize(uFlash[i].xyz - uEye);
		c += uFlashColor[i] * uFlash[i].w * exp(-(1. - dot(d, v)) * 26.) * .16;
	}
	o = vec4(c, 1);
}`;
