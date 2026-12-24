// The ground of the flight scene is one flat sheet: sea, sand, streets and lawns are painted by
// the coast formula in land.ts, so shore, surf and beach always fit together.
import { LAND_GLSL } from './land.ts';
import { HEAD, LIGHT } from './shaders-light.ts';

export const WAKES = 10;

export const GROUND_VERT = `${HEAD}
layout(location = 0) in vec2 aPos;
uniform mat4 uViewProj;
uniform vec3 uEye;
out vec3 vPos;
void main() {
	vPos = vec3(aPos.x * 14000. + uEye.x, 0, aPos.y * 14000. + uEye.z);
	gl_Position = uViewProj * vec4(vPos, 1);
}`;

const GROUND = `
float band(float d, float w, float px) { return 1. - smoothstep(w - px, w + px, d); }
vec3 lawn(vec2 p, float px) {
	float n = fbm(p * .045), fine = noise(p * 1.7) * exp(-px * .8);
	return mix(vec3(.1, .2, .05), vec3(.27, .34, .1), n) * (.75 + .5 * fine);
}
vec3 sand(vec2 p, float l, float px) {
	float steps = noise(p * 1.1) * .5 + noise(p * 3.3) * .5;
	vec3 c = vec3(.6, .47, .31) * (.9 + .16 * noise(p * .07) + .14 * (steps - .5) * exp(-px));
	// tracks of the beach buggy
	float track = min(abs(p.x - 368. - 3. * sin(p.y * .02)), abs(p.x - 370.4 - 3. * sin(p.y * .02)));
	c *= 1. - .16 * band(track, .35, px + .1);
	float wet = smoothstep(9. + 3. * sin(uTime * .5 + p.y * .03), 2., l);
	return c * mix(vec3(1), vec3(.55, .5, .46), wet);
}
/** Asphalt, lines, crossings, sidewalks. lamps: light of the street lamps */
vec4 street(vec2 p, vec2 d, float px, out vec3 lamps) {
	float wide = p.x < 0. && abs(p.y - 10.) < 40. ? 15. : 7.;
	float road = max(band(d.x, 7., px), band(d.y, wide, px));
	float walk = max(band(d.x, 11.5, px), band(d.y, wide + 4.5, px));
	bool joint = d.x < 11. && d.y < wide + 4.;
	vec3 asphalt = vec3(.085, .085, .095) * (.8 + .4 * noise(p * .4) + .2 * noise(p * 6.) * exp(-px * 2.));
	float along = d.x < d.y ? p.y : p.x, off = min(d.x, d.y);
	float dash = step(fract(along / 9.), .45);
	float line = joint ? 0. : band(off, .16, px) * dash + band(abs(off - 6.4), .1, px);
	float side = max(d.x, d.y);
	float zebra = !joint && side < 16. && side > 12. && off < 6.2 ? step(fract(off * .8), .5) : 0.;
	asphalt = mix(asphalt, vec3(.75, .72, .66), clamp(line + zebra * exp(-px * 3.), 0., 1.) * exp(-px * .35));
	vec3 plates = vec3(.5, .46, .43) * (.86 + .14 * step(.06, fract(along * .4)));
	vec2 q = vec2(mod(along + 14., 28.) - 14., off - 8.5);
	lamps = vec3(1., .56, .22) * exp(-dot(q, q) * .011) * (road + walk);
	return vec4(mix(plates, asphalt, road), walk);
}
vec3 ground(vec2 p, float l, float px, out vec3 lamps) {
	lamps = vec3(0);
	vec3 c = lawn(p, px);
	bool beach = p.x > 347.;
	bool key = p.x < -20. && p.x > -930.;
	if (beach) {
		c = sand(p, l, px);
		// the promenade with its waves of small stones
		float wave = step(0., sin(p.y * .5 + sin(p.x * 1.4) * 1.6));
		c = mix(c, mix(vec3(.72, .5, .48), vec3(.82, .76, .7), mix(wave, .5, clamp(px, 0., 1.))), band(abs(p.x - 352.), 4., px));
	} else if (key) c = mix(c, sand(p, l, px), smoothstep(16., 9., l));
	else {
		vec4 s = street(p, streets(p), px, lamps);
		vec3 yard = mix(c, vec3(.42, .39, .37), step(.52, noise(floor(p / 26.) * 1.7)) * .75);
		c = mix(yard, s.rgb, s.a * step(12., l + 12.));
		c = mix(vec3(.5, .48, .45), c, smoothstep(1.5, 2.5 + px, l));
	}
	return c;
}`;

const WATER = `
uniform vec4 uWakes[${WAKES}];
uniform sampler2D uMirror;
uniform vec2 uSize;
uniform float uMirrored;
vec2 slope(vec2 p, float px) {
	vec2 s = vec2(0);
	float a = 1.1, f = .035;
	vec2 dir = vec2(.8, .6);
	for (int i = 0; i < 6; i++) {
		float fade = exp(-px * f * 2.2);
		float w = dot(p, dir) * f * 6.28 + uTime * sqrt(f) * 5.5 + noise(p * f * 1.7) * 4.;
		s += dir * cos(w) * a * f * fade;
		dir = mat2(.36, -.93, .93, .36) * dir;
		f *= 1.95; a *= .62;
	}
	return s;
}
/** Foam behind boats and floats: a V that spreads and fades */
float wakes(vec2 p) {
	float foam = 0.;
	for (int i = 0; i < ${WAKES}; i++) {
		vec4 w = uWakes[i];
		vec2 v = p - w.xy;
		if (w.w < .01 || dot(v, v) > 26000.) continue;
		vec2 dir = vec2(sin(w.z), -cos(w.z));
		float back = -dot(v, dir), side = abs(dot(v, vec2(-dir.y, dir.x)));
		if (back < 0.) continue;
		float arm = exp(-abs(side - 1.2 - back * .21) * (1.1 / (1. + back * .035)));
		float core = exp(-side * side / (.8 + back * .45)) * exp(-back * .022);
		foam += (arm * .8 * exp(-back * .016) + core) * w.w * (.5 + .7 * noise(p * .9));
	}
	return min(foam, 1.);
}
vec3 water(vec3 pos, float l, vec3 view, float far, float px) {
	vec2 p = pos.xz;
	float deep = -l;
	vec2 s = slope(p, px);
	vec3 n = normalize(vec3(-s.x, 1., -s.y));
	float shade = shadow(pos, vec3(0, 1, 0));
	vec3 r = reflect(view, n);
	r.y = abs(r.y) + .015;
	vec3 sky = air(normalize(r));
	// lights on the water are longer than wide
	vec4 m = vec4(0);
	vec2 at = gl_FragCoord.xy / uSize + n.xz * vec2(.3, .8) * .35;
	for (int i = 0; i < 5; i++) m += texture(uMirror, at + vec2(0, (float(i) - 2.) * .013)) * .2;
	sky = mix(sky, m.rgb / max(m.a, .01), clamp(m.a, 0., 1.) * uMirrored * .9);
	float fresnel = .045 + .85 * pow(1. - max(0., dot(-view, n)), 3.4);
	// shallow water glows turquoise, the open sea is dark blue
	vec3 body = mix(vec3(.05, .42, .4), vec3(.006, .13, .2), smoothstep(4., 90., deep));
	body = mix(body, vec3(.004, .05, .12), smoothstep(90., 420., deep) * step(400., p.x));
	vec3 bed = vec3(.7, .6, .42) * (.8 + .4 * pow(noise(p * .33 + s * 4. + uTime * .2), 3.));
	body = mix(body, bed * vec3(.5, .95, .85), exp(-deep * .16) * .7);
	vec3 light = uAmbient * .9 + uSunColor * (.18 + .3 * max(0., uSun.y)) * mix(.55, 1., shade);
	vec3 c = mix(body * light, sky, fresnel);
	float spark = pow(max(0., dot(normalize(r), uSun)), mix(900., 130., clamp(far * .0012, 0., 1.)));
	c += uSunColor * spark * 3.2 * shade * step(.01, uSun.y);
	float surf = sin(deep * .42 - uTime * .85 + noise(p * .03) * 6.);
	float foam = smoothstep(.55, 1., surf) * smoothstep(30., 3., deep) * step(60., p.x) * smoothstep(.35, .7, noise(p * .25 + uTime * .1));
	foam += smoothstep(3.4, .2, deep + 1.4 * sin(uTime * .6 + p.y * .05)) * .7;
	foam = max(foam, wakes(p));
	c = mix(c, lit(vec3(.9), vec3(0, 1, 0), pos, shade), clamp(foam, 0., 1.) * .85);
	return c + flashes(pos, n) * fresnel * 1.5;
}`;

export const GROUND_FRAG = `${HEAD}
in vec3 vPos;
out vec4 o;
${LIGHT}
${LAND_GLSL}
${GROUND}
${WATER}
void main() {
	vec2 p = vPos.xz;
	vec3 v = vPos - uEye;
	float far = length(v), px = length(fwidth(p)) * .6;
	float l = land(p);
	vec3 c;
	if (l < 0.) c = water(vPos, l, v / far, far, px);
	else {
		vec3 lamps;
		vec3 up = vec3(0, 1, 0);
		vec3 a = ground(p, l, px, lamps);
		c = lit(a, up, vPos, shadow(vPos, up)) + a * lamps * uNight * 2.4;
	}
	o = vec4(haze(c, vPos), 1);
}`;
