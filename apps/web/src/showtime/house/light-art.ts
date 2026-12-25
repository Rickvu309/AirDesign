export const lightShader = `
uniform float uTime, uCone, uScreenW;
uniform vec3 uKeyPos, uKeyAim, uKey, uScreenPos, uScreen, uBack, uStarPos, uStar, uSignPos, uSign;
float hash(vec3 p){
  p = fract(p * .3183099 + vec3(.71, .113, .419));
  p *= 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float spot(vec3 p){
  vec3 a = normalize(uKeyAim - uKeyPos), d = p - uKeyPos;
  float c = acos(clamp(dot(a, normalize(d)), -1., 1.));
  return smoothstep(uCone, uCone * .72, c) * .92 + smoothstep(uCone * 2.8, uCone * .8, c) * .13;
}
vec3 lamp(vec3 pos, vec3 col, vec3 p, vec3 n, float reach, float wrap){
  vec3 l = pos - p;
  float d = length(l);
  return col * max(0., (dot(n, l / d) + wrap) / (1. + wrap)) / (1. + d * d / (reach * reach));
}
vec3 shine(vec3 pos, vec3 col, vec3 p, vec3 n, vec3 v, float k){
  vec3 h = normalize(normalize(pos - p) + v);
  return col * pow(max(dot(n, h), 0.), k);
}
vec3 panel(vec3 p){
  return vec3(clamp(p.x, uScreenPos.x - uScreenW * .5, uScreenPos.x + uScreenW * .5), clamp(p.y, uScreenPos.y - uScreenW * .28, uScreenPos.y + uScreenW * .28), uScreenPos.z);
}
vec3 lit(vec3 p, vec3 n, float wrap){
  vec3 s = panel(p);
  return uKey * spot(p) * max(0., (dot(n, normalize(uKeyPos - p)) + wrap) / (1. + wrap)) + lamp(s, uScreen, p, n, 2.6, wrap) * smoothstep(-.6, .7, p.z - uScreenPos.z) + lamp(vec3(p.x * .5, 4.5, -8.), uBack, p, n, 7., wrap) + lamp(uStarPos, uStar, p, n, 1.5, wrap) + lamp(uSignPos, uSign, p, n, 2.6, wrap);
}
`
