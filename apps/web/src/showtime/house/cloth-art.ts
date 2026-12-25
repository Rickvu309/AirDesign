export const velvetVertex = `
uniform float open, side, wide, z0, billow;
varying vec3 P, N;
varying float fold, up, inner;
vec3 drape(vec2 c){
  float lag = clamp(open * 1.22 - (1. - c.y) * .22 * (1. - open), 0., 1.);
  float w = mix(wide + .22, wide * .2 + .16, lag), n = wide * 2.6, ph = c.x * n * 6.2832 + side;
  float tight = mix(1., 1.75, lag);
  float a = .105 * tight * (1. + (1. - c.y) * .35);
  float s = sin(uTime * .55 + c.x * 5. + side * 2.) * (1. - c.y);
  float z = a * sin(ph + .9 * sin(ph * .31 + 1.3)) + a * .34 * sin(ph * 2.13 + 2.) * (1. - .4 * c.y) + s * .05;
  z += billow * (1. - c.y) * sin(c.x * 7. - uTime * 5.) * .28;
  float x = side * (wide + .1 + lag * 1.15 - c.x * w - a * .5 * cos(ph + .9 * sin(ph * .31 + 1.3))) + s * .03;
  return vec3(x, mix(.015 + .02 * sin(ph * .5), 7.4, c.y), z0 + z);
}
void main(){
  vec2 c = uv;
  vec3 p = drape(c), a = drape(c + vec2(.0012, 0.)) - p, b = drape(c + vec2(0., .01)) - p;
  N = normalize(cross(a, b));
  N *= N.z < 0. ? -1. : 1.;
  P = p;
  fold = (p.z - z0) / .2;
  up = c.y;
  inner = c.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`

export const velvetFragment = `
uniform vec3 tint;
uniform float wide;
varying vec3 P, N;
varying float fold, up, inner;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - P);
  float nap = noise(P * vec3(90., 26., 90.)) * .5 + noise(P * vec3(9., 2.2, 9.)) * .5;
  vec3 l = lit(P, n, .25);
  float ao = smoothstep(-1.15, .7, fold);
  vec3 c = tint * l * (.62 + .5 * nap) * mix(.12, 1., ao);
  c += tint * vec3(.9, 1.1, 1.3) * l * pow(1. - max(dot(n, v), 0.), 2.4) * 1.5 * mix(.3, 1., ao);
  float hem = P.y;
  if (hem < .34) {
    float strand = .55 + .45 * sin(inner * wide * 330.);
    float band = step(.25, hem) ;
    vec3 gold = vec3(1.25, .62, .17) * l * mix(strand * .75, 1., band);
    gold += vec3(1., .75, .4) * l * pow(max(n.z, 0.), 8.) * .35 * band;
    c = mix(gold * mix(.3, 1., ao), c, smoothstep(.33, .34, hem));
  }
  gl_FragColor = vec4(c + tint * uBack * .015, 1.);
}
`

export const swagVertex = `
varying vec3 P, N;
varying float q, cut;
uniform float wide, top, drop, swags;
vec3 f(vec2 c){
  float x = (c.x - .5) * wide * 2.3, s = fract(c.x * swags + .5), arc = 4. * s * (1. - s);
  float d = drop * (.52 + .48 * arc);
  float y = top - (1. - c.y) * d;
  float r = sin((1. - c.y) * 9. * (.55 + arc * .6)) * .09 * (1. - c.y * .4) + arc * .22 * (1. - c.y);
  return vec3(x, y, .34 + r);
}
void main(){
  vec3 p = f(uv), a = f(uv + vec2(.001, 0.)) - p, b = f(uv + vec2(0., .012)) - p;
  N = normalize(cross(a, b));
  N *= N.z < 0. ? -1. : 1.;
  P = p;
  q = uv.y;
  cut = uv.x * swags;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}
`

export const swagFragment = `
varying vec3 P, N;
varying float q, cut;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - P), l = lit(P, n, .4) + uKey * .012;
  vec3 t = vec3(.012, .085, .42);
  vec3 c = t * l + t * l * pow(1. - max(dot(n, v), 0.), 2.) * 1.3;
  c = mix(vec3(1.2, .58, .16) * l * (.6 + .4 * sin(cut * 260.)), c, smoothstep(.1, .115, q));
  gl_FragColor = vec4(c, 1.);
}
`
