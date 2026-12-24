// Fireworks and the sparks of the last era. Both are computed on the graphics card from the
// time or the scroll position alone, so they run backwards when the page is scrolled up.
import { STYLE_KINDS } from './shaders.ts';
import { LIGHT } from './timeline.ts';

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform int uStyle;
${STYLE_KINDS}`;
const RANDOM = `
vec3 rnd(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1)) * vec3(43758.55, 22578.15, 19642.35)); }
vec3 direction(vec2 r) {
	float z = r.x * 2. - 1., a = r.y * 6.2832, q = sqrt(1. - z * z);
	return vec3(q * cos(a), z, q * sin(a));
}`;

export const TRAIL = 9;

/** One rocket: gl_VertexID counts through its stars and their trails, there is no buffer. */
export const BURST_VERT = `${HEAD}
uniform mat4 uViewProj;
uniform vec3 uFrom, uColorA, uColorB;
uniform float uAge, uSeed, uPower, uScale, uMirror, uUnit;
uniform int uShape;
out vec4 vColor;
${RANDOM}
const int TRAIL = ${TRAIL};
void hide() { gl_Position = vec4(2, 2, 2, 1); gl_PointSize = 0.; vColor = vec4(0); }
void place(vec3 p, float size, vec3 color, float a) {
	gl_Position = uViewProj * vec4(p.x, p.y * uMirror, p.z, 1);
	if (p.y < 0.) { hide(); return; }
	gl_PointSize = clamp(size * uUnit * uScale / gl_Position.w, PIXELS ? 3. : 1.2, 64.);
	vColor = vec4(color * a, a);
}
void main() {
	int star = gl_VertexID / TRAIL, step_ = gl_VertexID % TRAIL;
	float k = float(step_) / float(TRAIL);
	if (uAge < 0.) {
		// the way up: a tail of sparks below the head
		if (gl_VertexID > 44) { hide(); return; }
		float back = float(gl_VertexID) * .013;
		float t = clamp(1. + uAge / 1.15 - back, 0., 1.);
		vec3 r = rnd(float(gl_VertexID) + uSeed) - .5;
		vec3 p = mix(vec3(uFrom.x * .93, 1., uFrom.z), uFrom, vec3(t, 1. - (1. - t) * (1. - t), t));
		p += r * back * 2.4 * uUnit;
		place(p, .55 * (1. - back), vec3(1., .75, .4) * (FILM ? 1.6 : 1.), t > 0. ? 1. - back * 1.6 : 0.);
		return;
	}
	vec3 r = rnd(float(star) * 1.37 + uSeed);
	vec3 r2 = rnd(float(star) * 2.11 + uSeed + 9.);
	float gap = uShape == 2 ? .085 : .04;
	float t = uAge - float(step_) * gap;
	if (t < 0.) { hide(); return; }
	vec3 dir = direction(r.xy);
	float big = FILM ? 1.55 : 1.;
	float speed = 15. * big * uPower * (.86 + .14 * r.z), life = 2.1 + r2.x * .7, fall = 2.2;
	if (uShape == 1) {
		float a = r.x * 6.2832;
		dir = normalize(vec3(cos(a), sin(a) * .45 + cos(a) * .35, sin(a)));
	} else if (uShape == 2) {
		speed *= .85; life = 3.6 + r2.x; fall = 3.6;
	} else if (uShape == 3) {
		float a = r.x * 6.2832, s = sin(a);
		dir = vec3(16. * s * s * s, 13. * cos(a) - 5. * cos(2. * a) - 2. * cos(3. * a) - cos(4. * a), 0) / 15.;
		speed = 13. * big * uPower;
	} else if (uShape == 4) {
		dir = direction(rnd(floor(float(star) / 14.) + uSeed).xy) + (r2 - .5) * .13;
		life = 2.8;
	} else if (star % 3 == 0) speed *= .55;
	vec3 p = uFrom + uUnit * dir * speed * (1. - exp(-1.7 * t)) / 1.7;
	p.y -= uUnit * fall * (t - (1. - exp(-1.1 * t)) / 1.1);
	float fade = 1. - smoothstep(life * .45, life, uAge + r2.y * .3);
	float twinkle = uAge > life * .5 ? .35 + .65 * step(.45, fract(r2.z * 9. + uAge * 7.)) : 1.;
	vec3 color = uShape == 2 ? mix(vec3(1., .82, .5), vec3(1., .42, .12), k + uAge * .15)
		: star % 3 == 0 ? uColorB : uColorA;
	if (FILM) color = mix(vec3(1., .95, .85) * 3., color * 2.3, smoothstep(0., .4, uAge));
	// many stars overlap in the distance: less light each keeps the color
	if (uStyle == 10) color *= color * .22;
	float a = fade * twinkle * (1. - k) * (uStyle == 3 ? step(k, .01) : 1.);
	if (a < .01) { hide(); return; }
	float size = (uStyle == 0 ? 1.7 : uStyle == 1 ? 1.9 : uStyle == 3 ? 1.25 * fade : uStyle == 6 ? .9 : uStyle == 7 ? 1.5 : FILM ? .8 : .62) * (1. - k * .6);
	place(p, size, color, PIXELS ? step(.2, a) : a);
}`;

export const POINT_FRAG = `${HEAD}
in vec4 vColor;
uniform float uMirror;
out vec4 o;
void main() {
	vec2 q = gl_PointCoord * 2. - 1.;
	float r = length(q), a;
	if (uStyle == 0 || uStyle == 6) a = 1.;
	else if (uStyle == 7) a = step(abs(q.x) + abs(q.y), 1.) * .8;
	else if (uStyle == 1) a = step(abs(q.x) * abs(q.y), .045) * step(r, 1.);
	else if (uStyle == 2) a = max(exp(-r * r * 5.), max(0., 1. - abs(q.x * q.y) * 26.) * (1. - r));
	else if (uStyle == 3) a = smoothstep(1., .85, r);
	else a = exp(-r * r * 4.5) * step(r, 1.);
	a = max(0., a) * (uMirror < 0. ? .55 : 1.);
	if (a < .004) discard;
	// flat design covers, everything else adds light
	o = vec4(vColor.rgb * a, uStyle == 3 ? vColor.a * a : 0.);
}`;

const f = (v: number) => v.toFixed(3);

/** The city as points; they rise, meet in one spot, burst and form the number. */
export const LIGHTS_VERT = `${HEAD}
layout(location = 0) in vec3 aCity;
layout(location = 1) in vec2 aGoal;
layout(location = 2) in vec4 aSeed;
uniform mat4 uViewProj;
uniform float uP, uTime, uScale, uMirror, uGoalSize, uBurstSize, uShare, uAspect, uGain;
uniform vec3 uCenter, uGoalAt;
out vec4 vColor;
${RANDOM}
vec3 era(float s, float t) {
	// every era gives its colors: videotex, homepage, flash, flat design, real light
	if (s < .16) return t < .33 ? vec3(0, 1, 1) : t < .66 ? vec3(1, 0, 1) : vec3(1, 1, 0);
	if (s < .32) return t < .5 ? vec3(.2, 1, .1) : vec3(1, .1, .6);
	if (s < .48) return t < .5 ? vec3(1, .45, .05) : vec3(.15, .55, 1);
	if (s < .64) return t < .5 ? vec3(.95, .25, .2) : vec3(.1, .8, .62);
	return t < .6 ? vec3(1, .66, .3) : vec3(.75, .85, 1);
}
void main() {
	float p = uP;
	vec3 r = aSeed.xyz * 2. - 1.;
	float show = smoothstep(-.03 + .1 * aSeed.x, .06 + .1 * aSeed.x, p);
	float lift = smoothstep(${f(LIGHT.rise)} + .05 * aSeed.y, ${f(LIGHT.rise + 0.2)}, p);
	float suck = smoothstep(${f(LIGHT.rise + 0.09)} + .06 * aSeed.z, ${f(LIGHT.hush - 0.05)} + .03 * aSeed.z, p);
	float gather = smoothstep(${f(LIGHT.burst + 0.13)} + .08 * aSeed.x, ${f(LIGHT.done - 0.1)} + .1 * aSeed.x, p);

	// up from the roofs in ribbons
	vec3 q = aCity;
	float ribbon = sin(q.x * .09 + q.z * .05) + .6 * sin(q.x * .043 - 1.7);
	q += .12 * sin(uTime * (.6 + aSeed.x) + aSeed.yzx * 40.) * smoothstep(0., .2, p);
	q.y += lift * lift * (16. + 11. * ribbon + 9. * aSeed.y * aSeed.y);
	q.x += lift * 9. * sin(q.y * .12 + ribbon * 2. + lift * 2.);
	// round and round into one spot, like water down a drain
	vec3 rel = q - uCenter;
	rel.x *= 1. - .35 * lift;
	float a = suck * (2.5 + 26. / (6. + length(rel) * .35)), c = cos(a), s = sin(a);
	rel.xy = mat2(c, s, -s, c) * rel.xy;
	q = uCenter + rel * pow(1. - suck, 1.35) + direction(aSeed.yw) * .3 * suck;

	// the great burst: one huge shell and six around it, every star drags a tail
	float shell = aSeed.x < .5 ? 0. : 1. + floor((aSeed.x - .5) * 11.99);
	float ray = floor(aSeed.y * (shell < .5 ? 520. : 130.)) + shell * 700.;
	vec3 rr = rnd(ray * 1.31 + 3.);
	float burst = clamp((p - ${f(LIGHT.burst - 0.03)} - .012 * shell) / .2, 0., 1.);
	float tail = burst * (1. - .55 * pow(aSeed.z, 1.6) * (1. - burst * .35));
	float ring = shell * 1.047 + .4;
	vec3 at = uCenter + (shell < .5 ? vec3(0) : vec3(cos(ring) * uAspect, sin(ring) * .55, -.2) * uBurstSize * .95 * smoothstep(0., .1, burst));
	float reach = uBurstSize * (shell < .5 ? 1.05 : .42) * (.82 + .18 * rr.z);
	vec3 star = at + direction(rr.xy) * (1. - exp(-4.6 * tail)) * reach;
	star.y -= tail * tail * uBurstSize * .3;
	star += (rnd(aSeed.w * 77.) - .5) * .5 * (1. + aSeed.z * 2.);
	q = mix(q, star, step(.0001, burst));

	bool free_ = aSeed.w > uShare;
	vec3 goal = uGoalAt + vec3(aGoal * uGoalSize, r.z * .5);
	goal += .0035 * uGoalSize * sin(uTime * (.8 + aSeed.y * 1.5) + aSeed.zxy * 50.);
	vec3 swirl = vec3(sin(aGoal.x * 5. + gather * 6.), cos(aGoal.x * 4. + gather * 5.), 0.) * uGoalSize * .35;
	// some never arrive: they keep raining as gold dust
	vec3 dust = uGoalAt + vec3(r.x * uGoalSize * 1.6, 0., r.z * 12.);
	dust.y += uGoalSize * (.9 - 2.2 * fract(aSeed.y + uTime * (.012 + .02 * aSeed.z)));
	q = mix(q, free_ ? dust : goal, gather) + swirl * gather * (1. - gather);

	if (q.y < 0.) { gl_Position = vec4(2, 2, 2, 1); gl_PointSize = 0.; vColor = vec4(0); return; }
	gl_Position = uViewProj * vec4(q.x, q.y * uMirror, q.z, 1);

	vec3 warm = aSeed.y < .74 ? vec3(1., .55, .2) : aSeed.y < .9 ? vec3(1., .85, .65) : vec3(.4, .65, 1.);
	// each era its own ribbon while rising, its own stars in the burst
	float band = fract(aCity.x * .011 + aCity.y * .012 + .5);
	vec3 rising = era(band, step(.5, fract(aCity.x * .05 + aCity.y * .03)));
	vec3 color = mix(warm, rising, smoothstep(${f(LIGHT.rise)}, ${f(LIGHT.rise + 0.12)}, p));
	if (burst > 0.) {
		vec3 own = shell < .5 ? mix(vec3(1., .42, .08), vec3(1., .7, .3), rr.y) : era(fract(shell * .19), step(.4, rr.z));
		color = mix(vec3(1., .95, .88), own, smoothstep(.0, .22, burst));
	}
	vec3 gold = mix(vec3(1., .5, .12), vec3(1., .8, .46), aSeed.x);
	color = mix(color, gold, gather);

	float shine = .5 + .5 * sin(uTime * (1.5 + aSeed.x * 4.) + aSeed.y * 90.);
	float light = show * (.4 + .4 * shine) * (1. + lift);
	light *= mix(1., .008, smoothstep(0., .75, suck) * (1. - step(.0001, burst)));
	if (burst > 0.) {
		float head = 1. - pow(aSeed.z, .8);
		light = (.05 + 2.3 * head * head * head) * (1. + .9 * exp(-burst * 9.)) * (1. - .55 * burst);
		light *= burst > .55 ? .55 + .9 * step(.5, fract(aSeed.w * 9. + uTime * 3.)) : 1.;
	}
	light = mix(light, (free_ ? .5 : .95) * (.55 + .55 * shine), gather);
	if (gather > .9 && aSeed.w < .03) light *= 1. + 12. * pow(shine, 14.);
	float size = .2 + .24 * pow(aSeed.w, 6.) + (burst > 0. ? .16 * (1. - gather) * (1. - aSeed.z) : 0.);
	gl_PointSize = clamp(size * uScale / gl_Position.w, 1.3, 24.);
	vColor = vec4(color * light * uGain, 0.);
}`;
