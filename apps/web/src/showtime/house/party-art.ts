export const partyVertex = `
attribute vec4 seed;
uniform float t, dpr, pxh;
varying vec3 c;
varying float r, f;
void main(){
  float a = t - seed.x * .9;
  vec3 p = position;
  p.y = 7.4 - a * (1.05 + seed.y * .9);
  p.x += sin(a * 2. + seed.z * 20.) * .3;
  f = cos(a * (3. + 4. * seed.w) + seed.z * 9.);
  r = a * (seed.y - .5) * 5.;
  c = mix(vec3(.4, .7, 1.7), mix(vec3(1.6, 1.7, 1.9), vec3(2., 1.05, .35), step(.72, seed.w)), step(.4, seed.w)) * (.4 + .5 * abs(f)) * step(0., a);
  vec4 m = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * m;
  gl_PointSize = (p.z > -1.8 ? smoothstep(3.9, 4.7, p.y) : 1.) * (.05 + .07 * seed.z) * projectionMatrix[1][1] * pxh / -m.z;
}
`

export const partyFragment = `
varying vec3 c;
varying float r, f;
void main(){
  vec2 q = (gl_PointCoord - .5) * 2.;
  q = mat2(cos(r), -sin(r), sin(r), cos(r)) * q;
  q.x /= max(.18, abs(f));
  float s = pow(abs(q.x), .62) + pow(abs(q.y), .62), e = fwidth(s);
  float a = smoothstep(1. + e * .5, 1. - e * 1.5, s);
  if (a < .01) discard;
  gl_FragColor = vec4(c, a);
}
`
