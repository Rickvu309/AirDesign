export const swarmVertex = `
attribute vec3 to, col;
attribute vec4 seed;
uniform float go, dpr, wide, grain, fade, pxh, size;
uniform vec3 heart;
varying vec3 c;
varying float rot, land, blur;
vec3 whirl(float a, float h){
  float r = mix(1.15, wide * .74, h * h);
  return vec3(r * sin(a), .35 + 4.6 * h, .3 + r * .62 * cos(a));
}
vec3 giant(vec4 s){
  float x = fract(s.x * 7.13), y = pow(max(0., 1. - pow(x, .58)), 1. / .58);
  vec2 o = fract(s.z * 13.7) > .5 ? vec2(x, y) : vec2(y, x);
  o *= vec2(fract(s.z * 31.3) > .5 ? 1. : -1., fract(s.z * 97.1) > .5 ? 1. : -1.);
  float deep = fract(s.z * 5.1), rim = step(.42, fract(s.x * 3.7)), k = mix(mix(.4, 1., sqrt(deep)), .97 + .03 * deep, rim);
  return vec3(o * k * size, (fract(s.y * 23.) - .5) * .5 * (1. - k * .7) * size);
}
void main(){
  float eye = step(.5, seed.w), late = step(1.5, seed.w), born = eye * (.01 + .1 * seed.x) + (1. - eye) * .07 * seed.x, t = clamp((go - born) / (1. - born), 0., 1.);
  float arm = floor(seed.y * 3.), h = clamp(seed.x + (go - .2) * .8, 0., 1.), a = go * 26. + arm * 2.0944 - h * 3.6 + (seed.z - .5) * .9;
  vec3 path = whirl(a, h) + (seed.zxy - .5) * .35;
  vec3 lift = position + vec3(sin(seed.z * 30.) * .2, 1.1 * smoothstep(0., .2, t), .3) * smoothstep(0., .18, t);
  vec3 p = mix(lift, path, smoothstep(.03, .2, t));
  float form = smoothstep(.24 + .1 * seed.x, .4 + .08 * seed.x, go), turn = 6.2832 * smoothstep(.44, .72, go) + sin(go * 9.) * .12, beat = 1. + .07 * sin((go - .46) * 50.) * smoothstep(.46, .48, go) * smoothstep(.6, .5, go);
  vec3 g = giant(seed) * beat;
  g.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * g.xz;
  p = mix(p, heart + g, form);
  float d = .67 + .13 * length((to.xy - uScreenPos.xy) / vec2(3., 1.7)) + .05 * seed.y;
  land = smoothstep(d, d + .13, go);
  vec3 swirl = to + vec3(cos(seed.y * 6.28 + go * 16.), sin(seed.y * 6.28 + go * 16.), .9) * (1. - land) * 1.5;
  p = mix(p, swirl, land);
  p = mix(p, to, land * land * land);
  vec4 m = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * m;
  float z = -m.z;
  float tw = .55 + .45 * sin(uTime * (3. + 5. * seed.y) + seed.z * 50.), big = .013 + .1 * pow(seed.y, 12.) + .016 * seed.x;
  blur = smoothstep(3.6, 1.2, z);
  big *= 1. - late * .999;
  float s = mix(big * (1.4 + blur * 1.2), grain, land);
  gl_PointSize = min(s * projectionMatrix[1][1] * pxh * .5 / z * mix(1.35, 2.2, land), pxh * .06);
  rot = seed.z * 6.28 + uTime * (seed.y - .5) * 2.;
  float lead = step(.93, seed.y);
  vec3 hot = mix(vec3(.05, .12, .42), vec3(.28, .4, .72), seed.y * seed.y) * (.3 + 1.1 * tw);
  hot = mix(hot, vec3(.8, .42, .13) * tw, step(.9, seed.z));
  hot *= (.62 + 3. * lead) * mix(1., .62, form);
  c = mix(hot * mix(.3, 1., smoothstep(5., 12., z)), col * mix(.9, 1., land), land) * mix(smoothstep(0., .03, t), smoothstep(-.02, .06, t) * mix(.2, 1., smoothstep(.0, .2, t)), 1. - eye) * mix(1., smoothstep(0., .5, land), late) * fade;
  land = smoothstep(.75, 1., land);
}
`

export const swarmFragment = `
varying vec3 c;
varying float rot, land, blur;
void main(){
  vec2 q = (gl_PointCoord - .5) * 2.;
  float cs = cos(rot * (1. - land)), sn = sin(rot * (1. - land));
  vec2 r = mat2(cs, -sn, sn, cs) * q;
  float s4 = pow(abs(r.x), .6) + pow(abs(r.y), .6);
  float star = smoothstep(1., .72, s4) + .22 * pow(max(0., 1. - length(q)), 2.5), bokeh = smoothstep(1., .82, length(q)) * (.6 + .4 * length(q)), tile = smoothstep(1., .9, max(abs(q.x), abs(q.y)) * 1.0);
  gl_FragColor = vec4(c * mix(mix(star, bokeh, blur), tile, land), 1.);
}
`
