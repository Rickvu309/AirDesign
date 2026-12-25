export const furShape = `
vec3 shape(vec3 p){
  float d = smoothstep(.25, -1., p.y);
  return vec3(p.x * (1. + d * .62), p.y * (p.y < 0. ? 1.9 : 1.), p.z * (1. + d * .4));
}
`

export const furVertex = `
attribute float shell, seed, fluff;
attribute vec3 hue;
varying vec3 P, N, Q, H;
varying float k;
void main(){
  vec3 n = normalize(normal), p = shape(n), e = shape(n + vec3(.01, 0., 0.));
  k = shell;
  Q = n * (1.05 - .1 * fluff) + seed * 7.;
  H = hue;
  float len = .3 * fluff * (.75 + .5 * noise(n * 3. + seed * 11.));
  vec3 g = vec3(sin(seed * 60. + n.y * 4.) * .12, -.55, .05) * shell * shell * len;
  p += (n * shell * len + g);
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
  P = w.xyz;
  N = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const furFragment = `
varying vec3 P, N, Q, H;
varying float k;
void main(){
  vec3 q = Q * 27., i = floor(q), f = fract(q) - .5;
  float h = hash(i);
  if (k > .02 && (k > h * 1.05 || length(f + (vec3(hash(i + 3.), hash(i + 5.), hash(i + 9.)) - .5) * .35) > .62 * (1. - k * .75))) discard;
  vec3 n = normalize(N), v = normalize(cameraPosition - P), s = panel(P), l = normalize(s - P);
  float nv = max(dot(n, v), 0.);
  float rim = pow(1. - nv, 2.2), through = pow(max(dot(-v, l), 0.), 3.), far = 1. / (1. + dot(s - P, s - P) * .035);
  vec3 back = (uScreen * far + uBack * .22 + uSign * .12) * (rim * (.35 + 1.1 * through)) * (.2 + .85 * k);
  vec3 key = uKey * (.05 + spot(P)) * .5 * rim * k;
  vec3 star = lamp(uStarPos, uStar, P, n, 1.7, .5) * (.3 + .7 * k);
  vec3 c = H * (star * 1.2 + key * 2. + (uScreen * .012 + uKey * .008 + uBack * .008) * (.25 + k)) + mix(H * 2.4, vec3(.75, .88, 1.), .42) * back;
  gl_FragColor = vec4(c, 1.);
}
`

export const hornVertex = `
varying vec3 P, N;
void main(){
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
  P = w.xyz;
  N = normalize(mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const hornFragment = `
varying vec3 P, N;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - P), s = panel(P);
  float rim = pow(1. - max(dot(n, v), 0.), 2.);
  vec3 c = (uScreen / (1. + dot(s - P, s - P) * .035) + uBack * .22 + uKey * .008) * rim * vec3(.2, .27, .42) + lamp(uStarPos, uStar, P, n, 1.7, .3) * vec3(.1, .16, .3) + shine(uStarPos, uStar, P, n, v, 30.) * .06;
  gl_FragColor = vec4(c, 1.);
}
`
