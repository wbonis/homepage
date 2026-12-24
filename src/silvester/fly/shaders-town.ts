// The houses: rounded blocks from town.ts with a painted facade per kind.
import { HEAD, LIGHT } from './shaders-light.ts';

export const BLOCK_VERT = `${HEAD}
layout(location = 0) in vec4 aCorner;
layout(location = 1) in vec2 aUp;
layout(location = 2) in vec3 iAt;
layout(location = 3) in vec3 iSize;
layout(location = 4) in vec4 iLook;
uniform mat4 uViewProj;
uniform float uFlip;
out vec3 vPos, vNormal, vLocal;
flat out vec4 vLook;
flat out vec3 vSize;
void main() {
	vec2 half_ = iSize.xz * .5;
	float r = min(iLook.z, min(half_.x, half_.y));
	vec2 q = aCorner.xy * (half_ - r) + aCorner.zw * r;
	vPos = iAt + vec3(q.x, aUp.x * iSize.y, q.y);
	vNormal = aUp.y > .5 ? vec3(0, 1, 0) : vec3(aCorner.z, 0, aCorner.w);
	vLocal = vec3(q.x, aUp.x * iSize.y, q.y);
	vLook = iLook;
	vSize = iSize;
	gl_Position = uViewProj * vec4(vPos.x, vPos.y * uFlip, vPos.z, 1);
}`;

const PAINT = `
const vec3 PASTEL[8] = vec3[8](vec3(.8, .27, .26), vec3(.2, .56, .46), vec3(.8, .56, .24), vec3(.16, .44, .68),
	vec3(.84, .4, .16), vec3(.42, .28, .64), vec3(.82, .34, .42), vec3(.64, .61, .56));
const vec3 NEON[5] = vec3[5](vec3(1., .08, .42), vec3(.05, .75, 1.), vec3(1., .35, .05), vec3(.5, .12, 1.), vec3(.05, 1., .55));
float boxed(vec2 f, vec2 margin, vec2 px) {
	vec2 a = smoothstep(margin - px, margin + px, f) * smoothstep(margin - px, margin + px, 1. - f);
	return a.x * a.y;
}
struct Surface { vec3 albedo; vec3 light; float gloss; vec3 tint; };
/** Window grid: share of glass, and the lamp behind it */
float panes(vec2 uv, vec2 cell, vec2 margin, float seed, out float lamp, out vec2 id) {
	vec2 g = uv / cell, px = fwidth(g) * .7 + .001;
	id = floor(g);
	float on = smoothstep(.1, .9, uNight) * mix(.2, .5, hash(vec2(seed * 77., 3.)));
	float lit_ = step(hash(id + seed * 91.), on);
	float blur = clamp(max(px.x, px.y) * 1.6, 0., 1.);
	float share = (1. - 2. * margin.x) * (1. - 2. * margin.y);
	lamp = mix(lit_ * (.25 + .75 * hash(id * 1.7 + seed)), on * .62, blur);
	return mix(boxed(fract(g), margin, min(px, .4)), share, blur);
}
vec3 lampColor(float v) { return mix(vec3(1., .42, .12), vec3(1., .72, .42), v); }
`;

const FACADES = `
Surface facade(vec2 uv, float seed, int kind, int tint) {
	Surface s = Surface(vec3(.6), vec3(0), 0., vec3(1));
	float lamp; vec2 id;
	vec3 paint = PASTEL[tint & 7];
	if (kind == 0) {
		float w = panes(uv + vec2(0, -.4), vec2(3.1, 3.4), vec2(.13, .24), seed, lamp, id);
		float stripe = smoothstep(.3, .24, abs(fract(uv.y / 3.4) - .06));
		s.albedo = mix(paint, mix(paint, vec3(.8), .55), stripe * .5);
		// the ground floor is all bars and awnings
		if (uv.y < 3.8) { s.albedo = mix(paint * .5, vec3(.8, .3, .25), step(.5, fract(uv.x * .7)) * step(2.7, uv.y)); s.light = lampColor(.4) * uNight * 1.6 * step(uv.y, 2.6); }
		else { s.albedo = mix(s.albedo, vec3(.05, .09, .12), w); s.gloss = w * .8; s.light = w * lamp * lampColor(hash(id)) * 1.5; }
	} else if (kind == 1) {
		float w = panes(uv, vec2(2.6, 3.6), vec2(.06, .1), seed, lamp, id);
		s.albedo = mix(vec3(.62, .59, .55), vec3(.04, .12, .16), w);
		s.gloss = w; s.tint = vec3(.75, .95, 1.); s.light = w * lamp * lampColor(hash(id)) * 1.3;
	} else if (kind == 2) {
		float w = panes(uv, vec2(1.7, 3.9), vec2(.035, .07), seed, lamp, id);
		s.tint = tint == 0 ? vec3(.6, .9, .98) : tint == 1 ? vec3(1., .8, .62) : tint == 2 ? vec3(.55, .72, .95) : vec3(.75, .95, .85);
		s.albedo = mix(vec3(.3, .32, .34), s.tint * .07, w);
		s.gloss = w * 1.25;
		float floor_ = step(hash(vec2(id.y, seed * 40.)), .35);
		s.light = w * lamp * lampColor(.8) * (.5 + .9 * floor_);
	} else if (kind == 3) {
		float w = panes(uv, vec2(2.4, 3.7), vec2(.2, .2), seed, lamp, id);
		s.albedo = mix(mix(vec3(.62, .55, .47), vec3(.5, .52, .55), seed), vec3(.05, .07, .1), w);
		s.gloss = w * .8; s.light = w * lamp * lampColor(hash(id)) * 1.4;
	} else {
		float w = panes(uv + vec2(0, .5), vec2(4.2, 3.2), vec2(.3, .28), seed, lamp, id);
		s.albedo = mix(mix(paint, vec3(.85, .8, .72), .5), vec3(.06, .08, .1), w);
		s.gloss = w * .5; s.light = w * lamp * lampColor(.2) * 1.6;
	}
	return s;
}
vec3 roof(vec2 q, int kind, vec3 size, float seed, int tint) {
	vec2 rim = size.xz * .5 - abs(q);
	float edge = min(rim.x, rim.y);
	if (kind == 4) {
		// clay tiles, two slopes
		float row = .8 + .2 * sin(q.x * 5.) * exp(-length(fwidth(q)) * 4.);
		return vec3(.5, .2, .11) * row * (.72 + .4 * step(0., q.y)) * (.85 + .3 * noise(q * .8 + seed * 50.));
	}
	vec3 c = mix(vec3(.42, .4, .38), vec3(.6, .57, .52), seed) * (.8 + .3 * noise(q * .5));
	return edge < .6 ? mix(PASTEL[tint & 7], vec3(.85), .4) : c;
}`;

export const BLOCK_FRAG = `${HEAD}
in vec3 vPos, vNormal, vLocal;
flat in vec4 vLook;
flat in vec3 vSize;
out vec4 o;
${LIGHT}
${PAINT}
${FACADES}
void main() {
	vec3 n = normalize(vNormal), v = normalize(vPos - uEye);
	int kind = int(vLook.x + .5), tint = int(vLook.w + .5);
	float seed = vLook.y;
	bool top = n.y > .5;
	vec2 uv = vec2(abs(n.x) > abs(n.z) ? vLocal.z + vSize.z * .5 : vLocal.x + vSize.x * .5, vPos.y);
	Surface s = Surface(vec3(.6), vec3(0), 0., vec3(1));
	if (kind < 5) {
		if (top) s.albedo = roof(vLocal.xz, kind, vSize, seed, tint);
		else s = facade(uv, seed, kind, tint);
	} else if (kind == 5) {
		s.albedo = mix(PASTEL[tint & 7], vec3(.74), .6);
		if (tint < 7 && !top) s.light = NEON[int(seed * 4.99)] * uNight * .55 * step(.5, fract(seed * 7.));
	} else if (kind == 6) s.albedo = vec3(.56, .53, .49) * (.85 + .25 * noise(vPos.xz * .3 + vPos.y * .4));
	else if (kind == 7) {
		s.albedo = NEON[tint % 5] * .5;
		s.light = NEON[tint % 5] * (.1 + uNight * 5.5) * (seed > .93 ? step(.2, noise(vec2(uTime * 9., seed))) : 1.);
	} else if (kind == 8) {
		float plank = step(.1, fract((top ? vLocal.x : vPos.y) * 1.6));
		s.albedo = (tint > 8 ? vec3(.45, .31, .2) : PASTEL[tint & 7]) * mix(.6, 1., mix(plank, .9, clamp(length(fwidth(vLocal)) * 2., 0., 1.)));
	} else {
		s.albedo = vec3(.04, .5, .55);
		n = top ? normalize(vec3(sin(vPos.x * 2. + uTime * 2.) * .05, 1., sin(vPos.z * 2.3 + uTime * 1.7) * .05)) : n;
		s.gloss = .5; s.light = vec3(.02, .5, .6) * uNight;
	}
	float shade = shadow(vPos, n);
	// darker toward the street, where less sky is seen
	float ao = top ? 1. : mix(.62, 1., smoothstep(0., 14., vPos.y));
	vec3 c = lit(s.albedo, n, vPos, shade) * ao + s.light;
	if (s.gloss > 0.) {
		// every pane sits a little differently in its frame
		vec2 pane = floor(uv / vec2(1.7, 3.9));
		vec3 bent = normalize(n + (vec3(hash(pane + seed), hash(pane + 7.), hash(pane + 3.)) - .5) * .035);
		vec3 r = reflect(v, bent);
		float f = (kind == 2 ? .42 : .16) + .58 * pow(1. - max(0., dot(-v, bent)), 4.);
		vec3 sky = air(normalize(vec3(r.x, abs(r.y) + .02, r.z)));
		sky = mix(sky, uHorizon * .3 + uAmbient * .2, smoothstep(.12, -.1, r.y + (vPos.y - 60.) * .002));
		c += sky * s.tint * min(1., f * s.gloss) * mix(.75, 1., shade);
		c += uSunColor * s.tint * pow(max(0., dot(r, uSun)), 700.) * 9. * shade * s.gloss;
	}
	o = vec4(haze(c, vPos), 1);
}`;

export const DEPTH_FRAG = `${HEAD}
void main() {}`;
