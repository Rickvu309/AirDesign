export const flatVertex = `
varying vec3 P;
void main(){
  vec4 p = modelMatrix * vec4(position, 1.);
  P = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}
`

export const skyFragment = `
varying vec3 P;
void main(){
  float d = length(vec2(P.x * .32, (P.y - 1.4) * .62));
  gl_FragColor = vec4(uBack * (exp(-d * d * .55) * .5 + exp(-d * .9) * .16) * (.94 + .06 * noise(P * 3.)), 1.);
}
`

export const boardsVertex = `
varying vec3 P;
varying vec4 S;
void main(){
  vec4 p = modelMatrix * vec4(position, 1.);
  P = p.xyz;
  S = projectionMatrix * viewMatrix * p;
  gl_Position = S;
}
`

export const boardsFragment = `
uniform sampler2D t;
uniform vec2 px;
uniform vec4 foot, foot2;
varying vec3 P;
varying vec4 S;
void main(){
  vec2 s = S.xy / S.w * .5 + .5;
  float plank = P.x / .42, id = floor(plank), e = abs(fract(plank) - .5);
  float grain = noise(vec3(P.x * 34. + id * 9., P.z * 1.6 + id * 3., id)) * .6 + noise(vec3(P.x * 90., P.z * 5., id)) * .4;
  float seam = smoothstep(.5, .478, e) * (1. - .75 * step(abs(fract(P.z * .31 + hash(vec3(id, 1., 2.))) - .5), .004));
  vec3 wood = mix(vec3(.05, .032, .026), vec3(.13, .078, .052), grain) * (.72 + .5 * hash(vec3(id, 3., 7.))) * mix(.2, 1., seam);
  vec3 n = vec3(0., 1., 0.), l = lit(P, n, .1);
  vec3 r = vec3(0.);
  float w = 0.;
  float spread = 1. + 5. * clamp(-P.z * .16, 0., 1.);
  for (int i = 0; i < 9; i++) {
    float a = float(i) * 2.4 + hash(P * 50.) * 1.2, d = sqrt(float(i) + .4) * spread;
    vec2 o = vec2(cos(a) * .7, sin(a) * 2.2) * d * px;
    o.y -= grain * px.y * 5.;
    r += texture2D(t, s + o).rgb;
    w += 1.;
  }
  r /= w;
  vec3 v = normalize(cameraPosition - P);
  float f = .1 + .9 * pow(1. - max(v.y, 0.), 4.);
  float sh = 1. - foot.w * exp(-dot((P.xz - foot.xy) / vec2(foot.z, foot.z * .5), (P.xz - foot.xy) / vec2(foot.z, foot.z * .5)));
  sh *= 1. - foot2.w * smoothstep(foot2.z, foot2.z * .7, abs(P.x - foot2.x)) * exp(-abs(P.z - foot2.y) * 3.);
  vec3 c = wood * l * 1.15 * sh + r * f * .62 * mix(.55, 1., seam) * (.7 + .5 * grain);
  gl_FragColor = vec4(c, 1.);
}
`

export const lipFragment = `
varying vec3 P;
void main(){
  vec3 l = lit(P, vec3(0., .2, 1.), .3);
  float m = smoothstep(-.1, -.07, P.y) ;
  vec3 c = mix(vec3(.02, .03, .06), vec3(.9, .42, .11), m) * l * .5;
  gl_FragColor = vec4(c, 1.);
}
`
