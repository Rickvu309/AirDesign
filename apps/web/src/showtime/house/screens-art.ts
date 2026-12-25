export const faceVertex = `
varying vec2 u;
varying vec3 P;
uniform float wob;
void main(){
  u = uv;
  vec3 p = position;
  p.z += wob * sin(uv.x * 9. + uTime * 18.) * .03;
  vec4 w = modelMatrix * vec4(p, 1.);
  P = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const faceFragment = `
varying vec2 u;
varying vec3 P;
uniform sampler2D a;
uniform float on, wipe, ink;
void main(){
  vec3 t = texture2D(a, u).rgb;
  t = mix(t / 12.92, pow((t + .055) / 1.055, vec3(2.4)), step(.04045, t));
  float d = length((u - .5) * vec2(1.78, 1.)) / 1.02, w = smoothstep(wipe * 1.25, wipe * 1.25 - .22, d + (noise(vec3(u * 26., 1.)) - .5) * .1), edge = w * (1. - w) * 4. * step(.001, wipe) * step(wipe, .999);
  vec3 dark = vec3(.012, .022, .045) + lit(P, vec3(0., 0., 1.), .2) * .012;
  vec3 c = mix(dark, t * on, w) + edge * vec3(.6, 1.1, 2.4) * 1.6;
  c = mix(c, dark + t * vec3(1.1, 1.5, 2.4) * ink, step(.0001, ink));
  gl_FragColor = vec4(c, 1.);
}
`

export const metalVertex = `
varying vec3 P, N;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
  P = w.xyz;
  N = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const metalFragment = `
varying vec3 P, N;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - P);
  vec3 c = lit(P, n, .3) * vec3(.05, .065, .1) + shine(uKeyPos, uKey * spot(P), P, n, v, 24.) * .16 + pow(1. - max(dot(n, v), 0.), 3.) * uBack * .3;
  gl_FragColor = vec4(c, 1.);
}
`
