export const eyeVertex = `
attribute vec4 state;
attribute vec3 hue;
varying vec3 P, N, L, H;
varying vec4 st;
uniform vec3 look;
void main(){
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
  P = w.xyz;
  L = position;
  H = hue;
  st = state;
  N = normalize(mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const eyeFragment = `
varying vec3 P, N, L, H;
varying vec4 st;
uniform vec3 look;
uniform float wide, bored, glow;
void main(){
  vec3 n = normalize(L), v = normalize(cameraPosition - P);
  float open = st.x, star = st.y;
  float top = mix(-.25, 1.15, open) - bored * .66 * open, low = -mix(.2, 1.1, open);
  float arc = n.x * n.x * .28;
  bool lid = n.y > top - arc || n.y < low + arc;
  vec3 d = vec3(st.zw, 0.);
  d.z = sqrt(max(.2, 1. - dot(d.xy, d.xy)));
  d = normalize(d);
  float a = acos(clamp(dot(n, d), -1., 1.)), pr = .46 - wide * .13;
  vec3 c;
  if (lid) {
    float e = smoothstep(.12, .0, min(abs(n.y - top + arc), 1.));
    c = H * ((.015 + .1 * min(1., uScreen.b)) + .22 * smoothstep(-.4, 1., n.y) * min(1.2, uScreen.b + uKey.b * .02) + .14 * pow(1. - max(dot(normalize(N), v), 0.), 2.)) * (1. + .5 * uStar) + H * uScreen * .03 * e;
    c *= mix(.22, 1., smoothstep(0., .3, open));
  }
  else {
    float under = smoothstep(top - arc, top - arc - .5, n.y);
    c = vec3(.8, .87, 1.) * mix(.34, .92, under) * (.45 + .55 * n.z) * glow;
    c *= mix(1., .55, smoothstep(.75, 1.4, a));
    float iris = smoothstep(pr + .16, pr + .13, a);
    vec3 ic = mix(vec3(.08, .28, .75), vec3(.3, .62, 1.), smoothstep(pr, pr + .16, a)) * glow * .8;
    c = mix(c, ic, iris);
    c = mix(c, vec3(.002, .005, .012), smoothstep(pr + .015, pr - .015, a));
    vec3 g1 = normalize(vec3(-.36, .46, .8)), g2 = normalize(vec3(.4, -.3, .86));
    c += (smoothstep(.2, .13, acos(dot(n, g1))) * 1.35 + smoothstep(.1, .06, acos(dot(n, g2))) * .5) * glow * step(n.y, top - arc);
    if (star > 0.) {
      vec2 q = n.xy / mix(.05, 1.02, star);
      float tw = sin(uTime * 5. + st.z * 40.) * .12;
      q = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * q;
      float s4 = pow(abs(q.x), .56) + pow(abs(q.y), .56);
      vec3 sky = vec3(.004, .012, .04);
      c = mix(mix(c, sky, star), vec3(.75, 1.05, 1.7) * 1.45 * glow, smoothstep(1.06, .94, s4));
    }
  }
  gl_FragColor = vec4(c, 1.);
}
`
