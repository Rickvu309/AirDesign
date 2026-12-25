export const beamVertex = `
uniform vec3 from, to;
uniform float r0, r1;
varying vec3 P, N;
varying float a;
void main(){
  vec3 d = normalize(to - from), s = normalize(cross(d, vec3(0., 0., 1.) + d.zxy * .01)), t = cross(s, d);
  a = .5 - position.y;
  vec3 n = s * normal.x + t * normal.z;
  P = mix(from, to, a) + (s * position.x + t * position.z) * mix(r0, r1, a);
  N = n;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}
`

export const beamFragment = `
uniform vec3 glow;
varying vec3 P, N;
varying float a;
void main(){
  vec3 v = normalize(cameraPosition - P);
  float e = abs(dot(normalize(N), v));
  e = pow(e, 2.6);
  float smoke = .55 + .9 * noise(P * vec3(1.1, .8, 1.1) + vec3(uTime * .11, -uTime * .07, 0.)) * noise(P * 2.7 - uTime * .09);
  gl_FragColor = vec4(glow * e * smoke * (1. - smoothstep(.35, 1., a)) * smoothstep(0., .06, a) / (1. + a * 2.5), 1.);
}
`

export const dustVertex = `
attribute float seed;
uniform float dpr, stir;
varying vec3 c;
void main(){
  vec3 p = position;
  float t = uTime * (.05 + seed * .06);
  p.x += sin(t * 3. + seed * 40.) * .5;
  p.y = mod(p.y + t * .6 + stir * seed * 1.6, 7.);
  p.z += cos(t * 2.3 + seed * 70.) * .4;
  c = uKey * spot(p) * .34 + uScreen * .05 / (1. + dot(p - uScreenPos, p - uScreenPos) * .3) + uStar * .22 / (1. + dot(p - uStarPos, p - uStarPos) * 2.) + uSign * .03;
  vec4 m = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * m;
  gl_PointSize = dpr * (4. + 26. * seed * seed) * 2.2 / -m.z;
}
`

export const dustFragment = `
varying vec3 c;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(c * smoothstep(1., .2, d), 1.);
}
`
