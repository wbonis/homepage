// How the Night is drawn: city, sky and river. uStyle is the era; styles 0-3 put out display
// colors, 4 and 5 light (tone mapped in post.ts). Alpha marks water (0) for the ripples.
/** 0 videotex, 1 homepage, 2 glossy, 3 flat, 4 real, 5 light, 6 demo, 7 polygons, 8 photo, 9 video call, 10 flight */
export const STYLE_KINDS = `
#define PIXELS (uStyle < 2 || uStyle == 6)
#define FILM (uStyle == 4 || uStyle == 5 || uStyle > 7)
`;

export const NOISE = `
float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * .1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
		mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
	float s = 0., a = .5;
	for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; }
	return s;
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
${STYLE_KINDS}`;

/** Light of the fireworks: position and power, color */
const FLASHES = `
uniform vec4 uFlash[4];
uniform vec3 uFlashColor[4];
`;

export const CITY_VERT = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aLocal;
layout(location = 3) in vec3 aInfo;
uniform mat4 uViewProj;
uniform int uStyle;
uniform float uTime, uMirror, uAge;
uniform vec3 uWheel;
out vec3 vPos, vNormal;
out vec2 vLocal;
flat out vec3 vInfo;
void main() {
	vec3 p = aPos;
	vec2 local = aLocal;
	if (aInfo.x < 1.5) {
		float grown = uAge >= aInfo.z ? 1. : .3 + .2 * aInfo.y;
		p.y *= grown;
		if (aInfo.x < .5) local.y = p.y;
	}
	if (aInfo.x > 3.5 && aInfo.x < 4.5) {
		// old computers turn the wheel in steps
		float t = PIXELS ? floor(uTime * 2.) / 2. : uTime;
		float a = t * .13, c = cos(a), s = sin(a);
		vec2 q = p.xy - uWheel.xy;
		p.xy = uWheel.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
	}
	vPos = p;
	vNormal = aNormal;
	vLocal = local;
	vInfo = aInfo;
	gl_Position = uViewProj * vec4(p.x, p.y * uMirror, p.z, 1);
	// the first 3D consoles had no fractions: corners jump from pixel to pixel
	if (uStyle == 7) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * 90. + .5) / 90. * gl_Position.w;
}`;

export const CITY_FRAG = `${HEAD}
in vec3 vPos, vNormal;
in vec2 vLocal;
flat in vec3 vInfo;
uniform int uStyle;
uniform float uTime, uMirror, uDim;
${FLASHES}
out vec4 o;
${NOISE}
bool is(float k) { return abs(vInfo.x - k) < .5; }
/** 1 inside a window; id for its light */
float window(vec2 cell, vec2 margin, out float id) {
	vec2 q = vLocal / cell;
	vec2 f = fract(q);
	id = hash(floor(q) + floor(vInfo.y * 977.));
	vec2 a = step(margin, f) * step(f, 1. - margin);
	return is(0.) && vLocal.y > .8 ? a.x * a.y : 0.;
}
vec3 pick(vec3 a, vec3 b, vec3 c, vec3 d) {
	float s = fract(vInfo.y * 7.31) * 4.;
	return s < 1. ? a : s < 2. ? b : s < 3. ? c : d;
}
vec3 rainbow(float t) { return .5 + .5 * cos(6.2832 * (t + vec3(0, .33, .67))); }

vec3 videotex() {
	float id, w = window(vec2(2.3, 2.7), vec2(.25), id);
	vec3 c = pick(vec3(0, 0, 1), vec3(1, 0, 1), vec3(0, 0, 1), vec3(0, 1, 1));
	if (is(1.)) c = vec3(0, 0, 1);
	if (is(2.)) c = vec3(0, 1, 0);
	if (is(3.)) c = vec3(1, 0, 0);
	if (is(4.)) c = vec3(1, 1, 0);
	if (is(5.)) c = vec3(1);
	if (is(6.)) c = vec3(0, 1, 0);
	if (is(7.)) c = vec3(1, 1, 0);
	return w > .5 && id > .35 ? (id > .5 ? vec3(1, 1, 0) : vec3(0)) : c;
}
vec3 homepage() {
	float id, w = window(vec2(1.7, 1.9), vec2(.24, .28), id);
	vec3 c = pick(vec3(.45, .45, .55), vec3(.5, .32, .3), vec3(.3, .42, .5), vec3(.42, .4, .3));
	if (is(2.)) c = vec3(.35, .3, .3);
	if (is(3.)) c = vec3(.8, .2, .2);
	if (is(4.)) c = vec3(1., .1, .8);
	if (is(5.)) c = vec3(.7);
	if (is(6.)) c = vec3(.6, .5, .3);
	if (is(7.)) return vec3(1, 1, .5);
	c *= .55 + .45 * max(0., dot(vNormal, normalize(vec3(.5, .6, .7))));
	return w > .5 ? (id > .45 ? vec3(1, 1, .4) : vec3(.05, .05, .2)) : c;
}
vec3 demo() {
	float id, w = window(vec2(1.9, 2.1), vec2(.25), id);
	vec3 c = mix(vec3(.02, .02, .12), vec3(.2, .1, .42), clamp(vPos.y / 26., 0., 1.));
	if (is(3.) || is(5.)) c = mix(vec3(.1, .1, .3), vec3(.75, .8, 1.), fract(vPos.y * .12 - uTime * .4));
	if (is(4.)) return rainbow(vInfo.y + uTime * .2);
	if (is(6.)) c = vec3(.35, .12, .3);
	if (is(7.)) return vec3(1, .9, .5);
	if (is(2.)) c = vec3(.1, .05, .2);
	if (vNormal.x > .5) c *= .5;
	return w > .5 && id > .5 ? (id > .75 ? vec3(1, .75, .2) : vec3(.3, .8, 1)) : c;
}
vec3 polygons() {
	float id, w = window(vec2(2.4, 2.6), vec2(.22), id);
	// a tiny texture, stretched over everything
	float grain = noise(floor(vLocal * 2.5) + vInfo.y * 50.) * .3 + .7;
	vec3 c = pick(vec3(.5, .42, .36), vec3(.42, .45, .5), vec3(.55, .36, .3), vec3(.38, .42, .36)) * grain;
	if (is(3.) || is(5.)) c = vec3(.6) * grain;
	if (is(4.)) c = vec3(.8, .25, .2);
	if (is(6.)) c = vec3(.55, .48, .35) * grain;
	if (is(7.)) return vec3(1, .85, .5);
	c *= .45 + .6 * max(0., dot(vNormal, normalize(vec3(-.6, .5, .6))));
	c = w > .5 ? (id > .4 ? vec3(.95, .8, .35) : vec3(.1, .12, .2)) : c;
	return mix(c, vec3(.34, .3, .42), smoothstep(2., -46., vPos.z) * .85);
}
vec3 glossy() {
	float id, w = window(vec2(1.4, 1.7), vec2(.2, .22), id);
	vec3 low = pick(vec3(.02, .22, .5), vec3(.75, .28, .02), vec3(.18, .42, .03), vec3(.32, .08, .45));
	vec3 high = pick(vec3(.25, .7, 1), vec3(1, .72, .15), vec3(.65, .92, .2), vec3(.85, .4, .95));
	vec3 c = mix(low, high, clamp(vPos.y / 24., 0., 1.));
	if (is(2.)) c = mix(vec3(.1, .1, .14), vec3(.5, .52, .6), vPos.y);
	if (is(3.) || is(5.) || is(4.)) c = mix(vec3(.5, .55, .62), vec3(1), .5 + .5 * vNormal.x);
	if (is(7.)) return vec3(1, .95, .8);
	c = mix(c, vec3(1, .97, .8), w * step(.4, id) * .85);
	// the shine that everything had to have
	float gloss = step(vLocal.x * .8 + 3., vLocal.y) * smoothstep(0., 20., vPos.y);
	return c * (.72 + .28 * max(0., vNormal.z)) + gloss * .22 * step(vInfo.x, .5);
}
vec3 flatDesign() {
	float id, w = window(vec2(1.9, 2.3), vec2(.3, .3), id);
	vec3 c = pick(vec3(.91, .3, .24), vec3(.1, .74, .61), vec3(.93, .94, .95), vec3(.95, .61, .07));
	if (is(2.)) c = vec3(.17, .24, .31);
	if (is(3.) || is(5.)) c = vec3(.93, .94, .95);
	if (is(4.)) c = vec3(.91, .3, .24);
	if (is(6.)) c = vec3(.61, .35, .71);
	if (is(7.)) return vec3(.95, .77, .06);
	if (vNormal.x < -.5) c *= .84;
	if (vNormal.x > .5) c *= .72;
	return w > .5 ? (id > .6 ? vec3(.98, .85, .4) : c * .78) : c;
}
vec3 flashes(vec3 n) {
	vec3 sum = vec3(0);
	for (int i = 0; i < 4; i++) {
		vec3 to = uFlash[i].xyz - vPos;
		float d2 = dot(to, to);
		sum += uFlashColor[i] * uFlash[i].w * (.35 + max(0., dot(n, to / sqrt(d2)))) * 420. / (d2 + 160.);
	}
	return sum;
}
vec3 real() {
	float id, w = window(vec2(.86, 1.12), vec2(.17, .2), id);
	vec3 n = normalize(vNormal);
	vec3 wall = pick(vec3(.05, .055, .075), vec3(.075, .06, .055), vec3(.035, .045, .07), vec3(.06, .06, .065));
	if (is(3.) || is(6.) || is(5.)) wall = vec3(.13, .12, .12);
	// sky from above, street lamps from below
	vec3 c = wall * (vec3(.12, .17, .34) * (.6 + .5 * n.y) + vec3(1.9, .95, .4) * exp(-vPos.y * .42) * 1.3);
	c += wall * flashes(n) * 1.6;
	float busy = fract(vInfo.y * 13.7) * .42 + .1;
	float on = step(1. - busy, id);
	float tone = fract(id * 57.3);
	vec3 lamp = tone < .72 ? vec3(1., .62, .28) : tone < .92 ? vec3(1., .86, .66) : vec3(.55, .75, 1.);
	c = mix(c, lamp * (.35 + 1.5 * fract(id * 91.7)) * on + wall * .1 + flashes(n) * .03, w);
	if (is(6.)) c += vec3(1., .6, .25) * (.12 + .3 * exp(-vPos.y * .15)) * (.4 + .6 * n.z);
	if (is(3.)) {
		float ring = smoothstep(28.4, 28.7, vPos.y) * smoothstep(30.2, 29.9, vPos.y);
		c += ring * vec3(.5, .8, 1.) * 1.5 + vec3(.1, .16, .4) * .5;
		c += vec3(1., .08, .05) * step(41.6, vPos.y) * (1.5 + 1.5 * sin(uTime * 2.4));
	}
	if (is(4.)) c = rainbow(vInfo.y * 2. + uTime * .06 + length(vPos.xy) * .02) * (vInfo.y > 0. ? 2.2 : 1.1);
	if (is(5.)) c += vec3(.25, .45, 1.) * .22 * smoothstep(0., 19., vPos.y);
	if (is(7.)) c = vec3(1., .62, .25) * 5.;
	float far = smoothstep(4., -50., vPos.z);
	return mix(c, vec3(.075, .06, .1), far * .42 * exp(-vPos.y * .035));
}
void main() {
	if (uMirror < 0. && vPos.y < .02) discard;
	vec3 c = uStyle == 0 ? videotex() : uStyle == 1 ? homepage() : uStyle == 2 ? glossy()
		: uStyle == 3 ? flatDesign() : uStyle == 6 ? demo() : uStyle == 7 ? polygons() : real();
	c *= uDim;
	if (uMirror < 0.) {
		if (uStyle == 0) c = c.g > .5 && c.r > .5 ? c : vec3(0);
		else c *= FILM ? .62 : .5;
	}
	o = vec4(c, uMirror > 0. ? 1. : 0.);
}`;

export const QUAD_VERT = `${HEAD}
layout(location = 0) in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0, 1); }`;

export const SKY_FRAG = `${HEAD}
uniform vec2 uSize;
uniform vec3 uRight, uUp, uForward;
uniform float uTan, uTime, uDim;
uniform int uStyle;
uniform vec3 uEye, uMoon;
${FLASHES}
out vec4 o;
${NOISE}
#define MOON uMoon.xy
vec3 videotex(vec2 d, bool water) {
	if (water) return vec3(0, 0, 1);
	if (length((d - MOON) * vec2(1, 1)) < .05) return vec3(1, 1, 0);
	return step(.9965, hash(floor(d * 60.))) * vec3(1);
}
vec3 homepage(vec2 d, bool water, vec2 px) {
	if (water) return vec3(.02, .05, .3) + .08 * step(.5, fract(d.y * 60. + sin(d.x * 30.) * .3));
	// the starry background tile: the same 90 pixels again and again
	vec2 t = mod(px, 90.);
	float s = step(.994, hash(floor(t / 2.) + 3.));
	vec3 c = vec3(0, 0, .16) + s * vec3(1, 1, .8);
	float m = length(d - MOON);
	return m < .055 ? vec3(.95, .95, .75) - .2 * step(.5, noise(d * 70.)) : c;
}
/** Copper bars: the color register changed in every screen line */
vec3 demo(vec2 d, bool water) {
	if (water) d.y = d.y * 1.6 + .03 * sin(d.x * 20. + uTime * 3.);
	vec3 c = mix(vec3(.22, .02, .3), vec3(0, 0, .08), smoothstep(0., .5, d.y));
	for (int i = 0; i < 6; i++) {
		float k = float(i);
		float y = .3 + .19 * sin(uTime * .9 + k * .42);
		float bar = max(0., 1. - abs(d.y - y) / .022);
		vec3 tint = .5 + .5 * cos(6.2832 * (k / 6. + vec3(0, .33, .67)));
		if (bar > 0.) c = mix(tint * bar, vec3(1), pow(bar, 6.) * .8);
	}
	float s = step(.985, hash(floor(vec2(d.x * 90. + uTime * (4. + 8. * hash(vec2(floor(d.y * 90.)))), d.y * 90.))));
	c = max(c, vec3(s * .8 * step(.05, d.y)));
	return water ? c * .5 : c;
}
vec3 polygons(vec2 d, bool water) {
	vec3 fog = vec3(.34, .3, .42);
	if (water) return mix(vec3(.12, .16, .32) + .12 * step(.55, noise(floor(vec2(d.x * 40. / (d.y + .1), uTime * 2. + 6. / (d.y + .04))))), fog, exp(-d.y * 12.));
	vec3 c = mix(fog, vec3(.05, .05, .16), smoothstep(.02, .4, floor(d.y * 26.) / 26.));
	float cloud = noise(floor(d * vec2(22., 44.)) * .35 + vec2(uTime * .1, 0.));
	c += .07 * step(.62, cloud);
	// a moon with six corners
	vec2 m = abs(d - MOON);
	return max(m.x * .87 + m.y * .5, m.y) < .05 ? vec3(.85, .82, .65) : c;
}
vec3 glossy(vec2 d, bool water) {
	if (water) return mix(vec3(.95, .45, .1), vec3(.16, .05, .3), smoothstep(0., .3, d.y));
	vec2 q = d - vec2(.06, .02);
	float ray = smoothstep(-.12, .12, sin(atan(q.x, q.y) * 18. + uTime * .25));
	vec3 c = mix(vec3(1., .62, .12), vec3(.35, .05, .42), smoothstep(0., .62, length(q)));
	c += ray * .1 * (1. - smoothstep(.1, .8, length(q)));
	float m = length(d - MOON);
	vec3 moon = mix(vec3(1), vec3(.75, .85, 1), smoothstep(-.05, .05, MOON.y - d.y));
	return mix(c + .25 * exp(-m * 14.), moon, smoothstep(.057, .054, m));
}
vec3 flatDesign(vec2 d, bool water) {
	if (water) return mix(vec3(.16, .32, .4), vec3(.13, .27, .35), step(.5, fract(d.y * 22.)));
	float m = length(d - MOON);
	vec3 c = vec3(.17, .24, .31) + vec3(.02, .03, .035) * (step(m, .28) + step(m, .19) + step(m, .12));
	float cloud = min(length((d - vec2(.17, .27)) * vec2(1, 1.6)), length((d - vec2(.22, .28)) * vec2(1, 1.4)));
	if (cloud < .04 && d.y > .255) return vec3(.23, .32, .4);
	return m < .06 ? vec3(.93, .94, .95) : c;
}
vec3 real(vec3 dir, bool water) {
	vec2 d = dir.xy / max(.2, -dir.z);
	vec3 c = mix(vec3(.105, .05, .055), vec3(.012, .02, .06), smoothstep(0., .34, d.y));
	c = mix(c, vec3(.004, .007, .024), smoothstep(.25, .9, d.y));
	vec2 cell = floor(d * 170.);
	float h = hash(cell);
	float star = smoothstep(.42, .0, length(fract(d * 170.) - .5)) * step(.986, h);
	c += star * (.35 + .65 * sin(uTime * (1. + h * 3.) + h * 90.) * .5 + .3) * smoothstep(.04, .3, d.y) * .9;
	float m = length(d - MOON);
	c += vec3(.8, .86, 1.) * (smoothstep(.034, .031, m) * (.62 - .4 * fbm(d * 60.)) + .1 * exp(-m * 13.)) * uMoon.z;
	// smoke over the city, lit by the fireworks
	float smoke = fbm(d * vec2(4., 7.) + vec2(uTime * .012, 0.));
	smoke = smoothstep(.35, .8, smoke) * smoothstep(.0, .12, d.y) * smoothstep(.75, .2, d.y);
	c += smoke * vec3(.02, .016, .024);
	for (int i = 0; i < 4; i++) {
		vec3 to = normalize(uFlash[i].xyz - uEye);
		float a = max(0., 1. - distance(to.xy / max(.2, -to.z), d) * 2.1);
		c += uFlashColor[i] * uFlash[i].w * (a * a * (.045 + smoke * .75));
	}
	return water ? c * vec3(.38, .44, .56) + vec3(.002, .004, .01) : c;
}
void main() {
	vec2 ndc = gl_FragCoord.xy / uSize * 2. - 1.;
	vec3 dir = normalize(uForward + uRight * ndc.x * uTan * uSize.x / uSize.y + uUp * ndc.y * uTan);
	bool water = dir.y < 0.;
	dir.y = abs(dir.y);
	vec2 d = dir.xy / max(.2, -dir.z);
	vec3 c = uStyle == 0 ? videotex(d, water) : uStyle == 1 ? homepage(d, water, gl_FragCoord.xy)
		: uStyle == 2 ? glossy(d, water) : uStyle == 3 ? flatDesign(d, water)
		: uStyle == 6 ? demo(d, water) : uStyle == 7 ? polygons(d, water) : real(dir, water);
	o = vec4(c * uDim, water ? 0. : 1.);
}`;
