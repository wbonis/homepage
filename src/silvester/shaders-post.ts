// The last step per era: ripples on the river, then the screen of the time: videotex blocks,
// 256 colors with dithering, clean pixels, or film with bloom.
import { NOISE, QUAD_VERT, STYLE_KINDS } from './shaders.ts';

export { QUAD_VERT };
const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSrc;
uniform vec2 uTexel, uDir;
out vec4 o;
`;

export const BRIGHT = `${HEAD}
void main() {
	vec2 uv = gl_FragCoord.xy * uTexel;
	vec3 c = min(texture(uSrc, uv).rgb, vec3(9));
	float l = max(c.r, max(c.g, c.b));
	o = vec4(c * smoothstep(.45, 1.3, l), 1);
}`;

export const BLUR = `${HEAD}
void main() {
	vec2 uv = gl_FragCoord.xy * uTexel;
	vec3 s = texture(uSrc, uv).rgb * .227;
	s += (texture(uSrc, uv + uDir * 1.385).rgb + texture(uSrc, uv - uDir * 1.385).rgb) * .316;
	s += (texture(uSrc, uv + uDir * 3.231).rgb + texture(uSrc, uv - uDir * 3.231).rgb) * .0703;
	o = vec4(s, 1);
}`;

export const COMPOSE = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uScene, uBloomA, uBloomB, uBloomC;
uniform vec2 uSize;
uniform float uTime, uBloom, uLoad, uHorizon, uSeam, uDpr, uRush, uNight;
uniform vec3 uSun;
uniform int uStyle;
out vec4 o;
${STYLE_KINDS}
${NOISE}
/** The river moves: sample beside the pixel, but never what stands on land. */
vec3 scene(vec2 uv) {
	vec4 c = texture(uScene, uv);
	if (c.a > .5 || uStyle == 0) return c.rgb;
	float near = max(0., uHorizon - uv.y) + .004;
	float t = PIXELS ? floor(uTime * 5.) / 5. : uTime;
	float bands = uv.y / near * 3.;
	vec2 shift = uStyle == 3
		? vec2(.006 * sign(sin(uv.y * 260. + t * 2.)), 0)
		: vec2(noise(vec2(uv.x * 14., log(near) * 26. + t * .9)) - .5,
			(noise(vec2(uv.x * 9. + 40., log(near) * 20. + t * .7)) - .5) * 1.6)
			* .02 * smoothstep(0., .12, near + .01);
	vec4 d = texture(uScene, uv + shift);
	vec3 w = d.a > .5 ? c.rgb : d.rgb;
	return w;
}
/** Real water at night: lights turn into long streaks, broken by small waves. */
vec3 river(vec2 uv) {
	vec4 c = texture(uScene, uv);
	if (c.a > .5) return c.rgb;
	float near = max(0., uHorizon - uv.y) + .002;
	float rows = log(near) * 34.;
	float wave = noise(vec2(uv.x * uSize.x / uSize.y * 9. / (near + .12), rows + uTime * 1.1)) - .5;
	float reach = .018 + near * .3;
	vec3 sum = vec3(0);
	float all = 0.;
	for (int i = 0; i < 9; i++) {
		float k = (float(i) + hash(gl_FragCoord.xy + float(i))) / 9. - .5;
		vec2 at = uv + vec2(wave * .016 * (.4 + near * 3.), k * reach + wave * reach * .7);
		vec4 d = texture(uScene, vec2(at.x, min(at.y, uHorizon)));
		float w = (1. - abs(k) * 1.4) * step(d.a, .5);
		sum += min(d.rgb, vec3(4)) * w;
		all += w;
	}
	vec3 s = all > 0. ? sum / all : c.rgb;
	return s * (.75 + .7 * smoothstep(-.1, .45, wave));
}
vec3 average(vec2 at, vec2 cell) {
	vec3 s = vec3(0);
	for (int i = 0; i < 4; i++) s += scene(at + (vec2(i % 2, i / 2) - .5) * cell * .5);
	return s / 4.;
}
vec3 videotex(vec2 uv) {
	float n = uSize.x > uSize.y ? 120. : 62.;
	vec2 cell = vec2(1., uSize.x / uSize.y) / n;
	vec2 id = floor(uv / cell);
	vec3 c = step(.42, average((id + .5) * cell, cell));
	// the picture arrives line by line, as at 1200 baud
	float rows = floor(1. / cell.y);
	float sent = uLoad * (rows + 2.), row = rows - id.y;
	if (row > sent) c = vec3(0);
	else if (row > sent - 1. && uLoad < 1.) c = uv.x < fract(sent) ? c : vec3(0);
	float line = .82 + .18 * sin(gl_FragCoord.y / uDpr * 3.1416);
	vec2 v = uv * 2. - 1.;
	return c * line * (1. - .3 * dot(v * v, v * v));
}
vec3 homepage(vec2 uv) {
	float px = max(2., floor(uSize.x / (uSize.x > uSize.y ? 480. : 230.)));
	vec2 id = floor(gl_FragCoord.xy / px);
	vec3 c = average((id + .5) * px / uSize, px / uSize);
	ivec2 b = ivec2(id) & 3;
	int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
	float d = (float(m[b.x + b.y * 4]) + .5) / 16. - .5;
	return floor(c * 5. + d + .5) / 5.;
}
/** 320 pixels across and 16 steps per color */
vec3 demo(vec2 uv) {
	float px = max(2., floor(uSize.x / (uSize.x > uSize.y ? 400. : 200.)));
	vec2 id = floor(gl_FragCoord.xy / px);
	return floor(average((id + .5) * px / uSize, px / uSize) * 15. + .5) / 15.;
}
/** Low resolution, but smeared by the TV cable */
vec3 polygons(vec2 uv) {
	vec2 cell = vec2(1., uSize.x / uSize.y) / (uSize.x > uSize.y ? 360. : 170.);
	vec2 at = uv / cell - .5, f = fract(at), i = floor(at) + .5;
	vec3 a = mix(scene(i * cell), scene((i + vec2(1, 0)) * cell), f.x);
	vec3 b = mix(scene((i + vec2(0, 1)) * cell), scene((i + 1.) * cell), f.x);
	vec3 c = mix(a, b, f.y);
	return floor(c * 31. + hash(floor(at)) * .8) / 31.;
}
vec3 film(vec2 uv);
/** Everything looks old if you want it to */
vec3 photo(vec2 uv) {
	vec3 c = film(uv);
	float l = dot(c, vec3(.3, .59, .11));
	c = mix(vec3(l), c, .72);
	c = pow(c, vec3(.78, .92, 1.12)) * vec3(1.08, .96, .78) + vec3(.09, .04, .1);
	vec2 v = uv - .5;
	c *= 1.08 - 1.5 * dot(v, v);
	c += vec3(.55, .2, .04) * smoothstep(.55, 0., distance(uv, vec2(1.02, .86))) * .7;
	return c;
}
/** Bad connection: blocks where something moves, and now and then nothing moves at all */
vec3 videoCall(vec2 uv) {
	float px = 9. * uDpr;
	vec2 id = floor(gl_FragCoord.xy / px);
	vec2 zone = floor(id / 5.);
	float bad = step(.52, noise(zone * .7 + floor(uTime * 1.4) * 3.7));
	vec3 rough = film((id + .5) * px / uSize);
	rough = floor(rough * 9. + .5) / 9.;
	return mix(film(uv), rough, bad * .9);
}
vec3 film(vec2 uv) {
	vec3 c = river(uv);
	c += (texture(uBloomA, uv).rgb * .5 + texture(uBloomB, uv).rgb * .55 + texture(uBloomC, uv).rgb * .6) * uBloom;
	c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
	c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
	vec2 v = uv - .5;
	c *= 1. - .5 * dot(v, v);
	return c + (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .018;
}
/** The first day: sun rays and lens flare, then a warm, rich film */
vec3 flight(vec2 uv) {
	vec2 out_ = uv - .5;
	vec3 c = vec3(0);
	// speed pulls the edge of the picture outward
	for (int i = 0; i < 4; i++) c += texture(uScene, uv - out_ * dot(out_, out_) * uRush * .07 * float(i)).rgb;
	c /= 4.;
	c += (texture(uBloomA, uv).rgb * .3 + texture(uBloomB, uv).rgb * .3 + texture(uBloomC, uv).rgb * .3) * uBloom * mix(.16, .75, uNight * uNight);
	if (uSun.z > 0. && uBloom > 0.) {
		vec3 rays = vec3(0);
		vec2 step_ = (uSun.xy - uv) / 14.;
		float start = hash(gl_FragCoord.xy);
		for (int i = 0; i < 14; i++) rays += texture(uBloomB, uv + step_ * (float(i) + start)).rgb * (1. - float(i) / 16.);
		c += min(rays, vec3(9)) * .012 * smoothstep(1.1, 0., distance(uv, uSun.xy));
		vec3 seen = min(texture(uBloomA, uSun.xy).rgb, vec3(4));
		float wide = uSize.x / uSize.y;
		for (int i = 0; i < 4; i++) {
			float k = float(i);
			vec2 at = mix(uSun.xy, vec2(.5), 1.35 + k * .32);
			float d = length((uv - at) * vec2(wide, 1.));
			float size = .025 + .03 * mod(k * 1.7, 2.);
			c += seen * (.5 + .5 * cos(k * 2.1 + vec3(0, 2, 4))) * smoothstep(size, size * .85, d) * .02;
		}
		c += seen * vec3(1., .5, .35) * exp(-abs(uv.y - uSun.y) * 190.) * exp(-abs(uv.x - uSun.x) * 3.) * .1;
	}
	c *= mix(.68, .95, uNight);
	c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
	c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
	float l = dot(c, vec3(.3, .59, .11));
	c = mix(vec3(l), c, 1.22);
	// teal in the shadows, pink and gold in the light
	c += vec3(-.02, .008, .03) * (1. - l) * (1. - l) + vec3(.03, .004, -.02) * l;
	c = mix(c, c * c * (3. - 2. * c), .3);
	c *= 1. - .45 * dot(out_, out_);
	return c + (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .014;
}
void main() {
	vec2 uv = gl_FragCoord.xy / uSize;
	vec3 c = uStyle == 10 ? flight(uv) : uStyle == 0 ? videotex(uv) : uStyle == 1 ? homepage(uv)
		: uStyle == 6 ? demo(uv) : uStyle == 7 ? polygons(uv)
		: uStyle == 8 ? photo(uv) : uStyle == 9 ? videoCall(uv) : FILM ? film(uv)
		: scene(uv) + (uStyle == 2 ? texture(uBloomA, uv).rgb * .25 * uBloom : vec3(0));
	// the edge at which the next era redraws the night
	float d = abs(gl_FragCoord.y - uSeam) / uDpr;
	if (uSeam > 0.) c += vec3(1., .85, .6) * (exp(-d * .9) + .22 * exp(-d * .09) * (.7 + .3 * noise(vec2(uv.x * 40., uTime * 6.))));
	o = vec4(c, 1);
}`;
