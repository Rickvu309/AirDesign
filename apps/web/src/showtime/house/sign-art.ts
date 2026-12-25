export const letterVertex = `
varying vec2 u;
varying vec3 P;
varying float d;
void main(){
  u = uv;
  vec4 q = instanceMatrix * vec4(position, 1.);
  d = q.z / .2;
  vec4 w = modelMatrix * q;
  P = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const letterFragment = `
varying vec2 u;
varying vec3 P;
varying float d;
uniform sampler2D t;
uniform float watt;
void main(){
  float a = texture2D(t, u).r;
  float cover = smoothstep(.5 - fwidth(a) * .6, .5 + fwidth(a) * .6, a);
  if (cover < .02) discard;
  float front = step(.99, d);
  float rim = smoothstep(.98, .7, texture2D(t, u, 2.5).r);
  vec3 l = uKey * spot(P) + uScreen * .06 + uBack * .1 + uStar * .25 / (1. + dot(P - uStarPos, P - uStarPos));
  vec3 side = vec3(.1, .2, .5) * l * (.3 + .7 * d) + vec3(.5, .75, 1.3) * watt * .22 * d;
  vec3 face = mix(vec3(.02, .07, .24) * (l + watt * 1.1), vec3(.9, .45, .13) * (l * .7 + watt * .5), rim);
  gl_FragColor = vec4(mix(side, face, front), cover);
}
`

export const bulbVertex = `
attribute float seed;
varying float s;
varying vec3 N, P;
void main(){
  s = seed;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
  P = w.xyz;
  N = normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const bulbFragment = `
varying float s;
varying vec3 N, P;
uniform float watt, chase;
void main(){
  float on = watt * smoothstep(s, s + .1, watt * 1.1);
  on *= 1. - .3 * step(.5, fract(s * 13. + uTime * .9)) * chase;
  vec3 off = vec3(.25, .3, .4) * (uKey * spot(P) + .12 * uScreen + .1 * uBack) * .5;
  gl_FragColor = vec4(off + mix(vec3(1.5, .72, .24), vec3(3.4, 2.7, 1.75), max(N.z, 0.)) * on * 1.25, 1.);
}
`

export const ropeFragment = `
varying vec3 P;
void main(){
  gl_FragColor = vec4(vec3(.5, .42, .3) * (uKey * spot(P) * .4 + uSign * .12 + uBack * .2 + .01), 1.);
}
`
