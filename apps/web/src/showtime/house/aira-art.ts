export const bodyVertex = `
varying vec3 P, N;
uniform float len;
void main(){
  vec3 q = position;
  q.y += sign(q.y) * len * .5;
  vec4 w = modelMatrix * vec4(q, 1.);
  P = w.xyz;
  N = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const bodyFragment = `
varying vec3 P, N;
uniform float hot;
uniform vec3 ink;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - P);
  vec3 l = lit(P, n, .45) - lamp(uStarPos, uStar, P, n, 1.5, .45);
  l = min(l, vec3(2.2));
  vec3 c = ink * (l * .75 + .06) + (shine(uKeyPos, uKey * spot(P), P, n, v, 46.) + shine(uScreenPos, uScreen, P, n, v, 22.) * .25) * .35;
  c += ink * pow(1. - max(dot(n, v), 0.), 2.5) * (.4 + .7 * uBack + uScreen * .2);
  c = mix(c, ink * 1.5 + .25, clamp(hot, 0., .85));
  c += hot * vec3(.2, .4, .95);
  gl_FragColor = vec4(c, 1.);
}
`

export const haloVertex = `
varying vec2 u;
void main(){
  u = uv - .5;
  vec4 m = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.);
  m.xy += position.xy * modelMatrix[0][0];
  gl_Position = projectionMatrix * m;
}
`

export const haloFragment = `
varying vec2 u;
uniform float k;
void main(){
  float d = length(u) * 2.;
  float r = pow(max(0., 1. - d), 3.);
  float ray = pow(max(0., 1. - abs(u.x) * 28.), 2.) * pow(max(0., 1. - abs(u.y) * 2.), 3.) + pow(max(0., 1. - abs(u.y) * 28.), 2.) * pow(max(0., 1. - abs(u.x) * 2.), 3.);
  gl_FragColor = vec4(vec3(.35, .62, 1.3) * (r * .42 + ray * .3) * k, 1.);
}
`
