export const downShader = `
uniform sampler2D t;
uniform vec2 px;
uniform float cut;
void main(){
  vec3 c = texture2D(t, v).rgb * 4.;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.);
    c += texture2D(t, v + o * px).rgb;
  }
  c /= 8.;
  float m = max(c.r, max(c.g, c.b));
  c *= mix(1., smoothstep(.9, 2.4, m), cut);
  gl_FragColor = vec4(min(c, vec3(12.)), 1.);
}
`

export const upShader = `
uniform sampler2D t;
uniform vec2 px;
uniform float k;
void main(){
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.);
    c += texture2D(t, v + o * px).rgb * 2.;
    c += texture2D(t, v + vec2(o.x * float(i == 0 || i == 3), o.y * float(i == 1 || i == 2)) * px * 2.).rgb;
  }
  gl_FragColor = vec4(c / 12. * k, 1.);
}
`

export const gradeShader = `
uniform sampler2D t, b;
uniform float time, bloom, white, black, burn, aspect, grain;
void main(){
  vec2 q = v - .5;
  float r = dot(q, q);
  vec2 o = q * r * .006;
  vec3 c = vec3(texture2D(t, v - o).r, texture2D(t, v).g, texture2D(t, v + o).b) + texture2D(b, v).rgb * bloom;
  c *= 1. - smoothstep(.12, .62, r * 1.15) * .62;
  c *= burn;
  float m = max(c.r, max(c.g, c.b));
  if (m > .8) {
    float e = .8 + .2 * (1. - exp(-(m - .8) / .55));
    c *= e / m;
    c = mix(c, vec3(e), clamp((m - 1.05) * .16, 0., .85));
  }
  float l = dot(c, vec3(.2, .7, .1));
  c = mix(c, c * vec3(.86, .97, 1.16), (1. - smoothstep(0., .35, l)) * .6);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (fract(sin(dot(v * 917. + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * grain;
  c = mix(c * (1. - black), vec3(.961, .961, .949), white);
  gl_FragColor = vec4(c, 1.);
}
`
