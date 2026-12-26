export const others = 7

const pick = Array.from(
  { length: others },
  (_, at) =>
    `${at > 0 ? "else " : ""}if (which == ${at}) c = seen(more[${at}], their[${at}], w, z, theirs[${at}]).rgb;`,
).join("\n        ")

export const roundVertex = `varying vec2 place;
  uniform vec2 across;
  void main() { place = position.xy * across * 1.05; gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 0., 1.); }`

export const roundFragment = `varying vec2 place;
  uniform sampler2D map, more[${others}];
  uniform vec4 at, their[${others}];
  uniform vec2 its, theirs[${others}], lit, across, sun;
  uniform float edge[64], turn, done, seed, pixel;
  uniform vec3 paper;
  uniform int act;
  const float around = 6.2831853;
  vec2 turned(vec2 q, float a) { float c = cos(a), s = sin(a); return vec2(c * q.x - s * q.y, s * q.x + c * q.y); }
  float hash(vec2 q) { vec3 a = fract(vec3(q.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
  float outCubic(float x) { x = clamp(1. - x, 0., 1.); return 1. - x * x * x; }
  vec4 seen(sampler2D image, vec4 where, vec2 q, float size, vec2 own) {
    vec4 c = textureLod(image, where.xy + q * where.zw, max(0., log2(own.x / (pixel * size))));
    return vec4(c.rgb * own.y, 1.);
  }
  float rim(vec2 q) {
    float a = fract(-atan(q.y, q.x) / around) * 64.;
    int from = int(a) & 63;
    return mix(edge[from], edge[(from + 1) & 63], fract(a));
  }
  bool on(vec2 q, float a) { return length(q) < .975 * rim(turned(q, a)); }
  vec3 face(vec2 q, float a, float size) {
    vec2 w = turned(q, a);
    float was = max(1. + dot(lit, w), .3), now = max(1. + dot(lit, q), .3);
    return seen(map, at, w, size, its).rgb * clamp(now / was, .6, 1.7) * (.93 + .17 * dot(q, vec2(-.6, .8)));
  }
  float drop(vec2 q, float size, float far) {
    vec2 s = sun * far;
    float t = clamp(dot(q, s) / max(dot(s, s), 1e-5), 0., 1.);
    return 1. - smoothstep(size * .965, size, length(q - s * t));
  }
  vec3 shade(float s) {
    vec3 deep = paper * paper * .42 + paper * .16;
    return mix(paper * (1.03 - .05 * length(place) / length(across)), deep, s);
  }
  bool slice(vec2 w) { float a = mod(atan(w.y, w.x) - 1.9 + 3.1415927, around) - 3.1415927; return abs(a) < .3927; }
  float grown(vec2 cell, float ring) {
    float out_ = max(abs(cell.x), abs(cell.y));
    return out_ < .5 ? 1. : outCubic((ring - out_ + .75 - .35 * hash(cell + seed)) * 1.1);
  }
  vec3 alone(float land) { return on(place, turn) ? face(place, turn, 1.) : shade(drop(place, .975, land)); }
  vec3 grid() {
    float ring = done < .16 ? 0. : (done - .16) * 7.5, s = 0.;
    vec2 cell = floor(place / 2.42 + .5);
    for (int a = -1; a <= 0; a++) for (int b = 0; b <= 1; b++) {
      vec2 near = cell + vec2(a, b);
      float size = grown(near, ring);
      if (size > .01) s = max(s, drop(place - near * 2.42, .975 * size, size));
    }
    float size = grown(cell, ring);
    vec2 q = (place - cell * 2.42) / max(size, .001);
    float a = turn + hash(cell + seed) * around * step(.5, length(cell));
    return size > .01 && on(q, a) ? face(q, a, size) : shade(s);
  }
  vec3 fan() {
    float dealt = 22. * (1. - pow(1. - done, 1.7)), dark = 0.;
    for (int n = 0; n < 30 && float(n) < dealt + 1.; n++) {
      float i = min(float(n), dealt), a = 2. - i * .62 - done * .2;
      vec2 q = place - vec2(cos(a), sin(a)) * .32 * pow(i, .94);
      float own = turn - i * .35;
      if (on(q, own)) return face(q, own, 1.) * (1. - .55 * dark) * (1. - .012 * i);
      dark = max(dark, drop(q, .975, .32));
    }
    return shade(dark);
  }
  vec3 burst(float land) {
    if (on(place, turn)) return face(place, turn, 1.);
    float o = .86 * outCubic(done * 1.1 + .22) + .05 * done, s = drop(place, .975, land);
    vec2 stretch = vec2(max(1., .72 * across.x / across.y), max(1., .72 * across.y / across.x));
    for (int n = 0; n < 24; n++) {
      float i = float(n), ring = n < 6 ? 2.5 : n < 13 ? 4.1 : 5.9, a = 2.2 - i * 2.39996 - .8 * o;
      vec2 m = vec2(cos(a), sin(a)) * ring * (.92 + .16 * hash(vec2(i, seed))) * o * stretch;
      float z = (n < 6 ? .72 : .62) + .3 * hash(vec2(seed, i));
      vec2 q = (place - m) / z;
      if (length(q) < .97) {
        vec2 w = turned(q, turn + i);
        vec3 c = vec3(0.);
        int which = n % ${others};
        ${pick}
        return c * (.93 + .17 * dot(q, vec2(-.6, .8))) * (1. - .5 * s);
      }
      s = max(s, drop(place - m, .97 * z, .7));
    }
    return shade(s);
  }
  vec3 piece() {
    float off = .8 * outCubic((done - .1) * 1.6), a = 1.9 - turn, big = 1. + off * .2, s = 0.;
    vec2 d = vec2(cos(a), sin(a)) * off, q = (place - d) / big, far = sun * (1. + 1.6 * off);
    for (int i = 1; i <= 64; i++) {
      vec2 o = place - sun * float(i) / 64., l = (place - d - far * float(i) / 64.) / big;
      if ((on(o, turn) && !slice(turned(o, turn))) || (on(l, turn) && slice(turned(l, turn)))) { s = 1.; break; }
    }
    if (on(q, turn) && slice(turned(q, turn))) return face(q, turn, big) * 1.04;
    if (!on(place, turn) || slice(turned(place, turn))) return shade(s);
    bool under = off > .02 && s > .5 && slice(turned(place - far * .5 - d, turn));
    return face(place, turn, 1.) * (under ? .7 : 1.);
  }
  vec3 echo() {
    float n = 0., size = 1., more_ = 1.55 + .12 * done, a = turn;
    for (int i = 0; i < 9 && !on(place / size, a); i++) {
      size *= more_;
      n += 1.;
      a = (mod(n, 2.) < .5 ? .3 : -.3) * turn + n * .7;
    }
    if (n < .5) return face(place, turn, 1.);
    float inner = size / more_;
    vec3 c = face(place / size, a, size);
    return c * (1. - .6 * drop(place, .975 * inner, .2 * inner)) * (1. - .05 * n);
  }
  vec3 world() {
    float r = length(place), s = mix(1.22, .74, .55 * outCubic(done) + .45 * done), q = r <= 1. ? r : 1. + (r - 1.) * s;
    vec2 own = vec2(its.x, mix(1., its.y, .5));
    return seen(map, at, turned(place * q / max(r, 1e-4), turn * .55), 1. / max(s, 1.), own).rgb;
  }
  void main() {
    float land = 1. + .9 * (1. - outCubic(done * 3.2));
    vec3 c = act == 0 ? alone(land) : act == 1 ? grid() : act == 2 ? fan() : act == 3 ? burst(land)
      : act == 4 ? piece() : act == 5 ? echo() : world();
    gl_FragColor = vec4(c, 1.);
  }`
