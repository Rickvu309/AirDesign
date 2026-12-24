---
name: illustrate-animals
description: "Run before you draw a dog, wolf, fox or cat with `draw`: worked SVG of a three-quarter canine head and a cat head, how the muzzle projects, and how to break a fur edge into clumps."
---

# Draw an animal head

## Helpers

```
const r = (v) => Math.round(v * 10) / 10;
const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
const fur = (pts, size = 14, lean = 0.6) => {
  const turn = [[1, 0.7], [0.55, 1.1], [1.35, 0.8], [0.8, 1.2], [0.4, 0.6]];
  let d = `L${pts[0].join(" ")}`, n = 0;
  pts.slice(1).forEach((b, i) => {
    const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], count = Math.max(1, Math.round(l / size / 1.4));
    for (let k = 0; k < count; k++) {
      const [tall, wide] = turn[n++ % 5], at = (f) => [a[0] + u[0] * l * f, a[1] + u[1] * l * f], s = at(k / count), e = at((k + 1) / count), h = size * tall;
      const t = [e[0] + u[1] * h + u[0] * h * lean, e[1] - u[0] * h + u[1] * h * lean], m = [s[0] + u[1] * h * 0.75 * wide, s[1] - u[0] * h * 0.75 * wide];
      d += `Q${r(m[0])} ${r(m[1])} ${r(t[0])} ${r(t[1])}Q${r(e[0] + u[1] * h * 0.3)} ${r(e[1] - u[0] * h * 0.3)} ${r(e[0])} ${r(e[1])}`;
    }
  });
  return d;
};
```

`fur` takes points, a clump size and a lean. It runs clockwise round a shape and breaks that edge into clumps of five uneven sizes that all lie the way you travel. It starts with `L`, so put it between other path commands. Use it where fur really parts: cheek, chest, nape, belly, back of the leg and tail. Keep the forehead, muzzle and front of the legs smooth. `size` 10 suits a short coat, 20 a ruff. Inside a form, one or two clumps along the shadow's edge are enough; never strokes all over.

## Fox, dog or wolf, three-quarter

```
const coat = { base: "#d9722f", shade: "#a44a22", light: "#f8e8d2", cool: "#d3b9a6", dark: "#33211f", eye: "#e0a23a" };
const fox = `<svg viewBox="0 0 360 380"><g id="Neck">${fill("M200 128" + fur([[226, 128], [276, 196], [304, 290], [312, 380]], 20) + "L96 380L120 270Z", coat.shade)}
${fill("M150 236" + fur([[214, 236], [212, 290], [190, 330], [160, 352], [128, 330], [104, 290], [112, 244]], 18, 0.8) + "Z", coat.light)}${fill("M106 244L236 226C240 266 214 296 172 296C134 294 112 270 106 244Z", coat.cool)}</g>
<g id="Far ear">${fill("M112 104C102 70 104 36 116 14C138 30 154 58 160 88Z", coat.shade)}${fill("M120 96C114 70 114 50 119 34C134 50 144 70 146 90Z", coat.dark)}</g>
<g id="Head">${fill("M112 100C136 80 184 74 222 96C246 112 258 136 260 166" + fur([[260, 166], [264, 200], [250, 232]], 15) + "L214 258" + "C190 262 160 260 136 254L92 190C92 150 96 120 112 100Z", coat.base)}
${fill("M240 120C254 140 260 160 264 200L250 232L214 258C190 262 160 260 136 254C176 244 206 222 214 190C220 166 232 146 240 120Z", coat.shade)}
${fill("M196 206C214 198 236 204 250 230" + fur([[250, 230], [226, 256], [186, 268]], 15, 0.3) + "L134 254Z", coat.light)}</g>
<g id="Near ear">${fill("M176 88C184 52 206 22 234 8C250 40 252 84 238 122C222 104 200 92 176 88Z", coat.base)}${fill("M196 88C202 62 214 42 230 28C238 54 238 80 230 104C220 96 208 90 196 88Z", coat.dark)}${fill("M200 90Q206 74 214 66Q212 78 218 76Q216 88 224 86Q222 96 230 104Q214 92 200 90Z", coat.light)}</g>
<g id="Muzzle">${fill("M112 146C96 160 70 184 48 204C38 214 40 228 52 234C76 248 116 262 150 254C184 246 204 222 206 198C190 190 170 176 156 158Z", coat.light)}
${fill("M50 232C76 248 116 262 150 254C184 246 204 222 206 198C190 222 160 236 128 236C98 236 72 232 50 232Z", coat.cool)}
${fill("M110 130C98 156 70 180 50 200C62 206 78 204 92 196C116 184 140 174 160 160Z", coat.base)}</g>
<g id="Nose">${fill("M40 206C44 196 60 194 70 200C72 212 64 222 54 224C44 222 38 214 40 206Z", coat.dark)}${fill("M46 203Q54 198 62 202Q54 206 46 203Z", "#7d6660")}</g>
<g id="Mouth"><path d="M54 224Q62 236 84 234Q116 236 142 220" fill="none" stroke="${coat.dark}" stroke-width="3" stroke-linecap="round"/></g>
<g id="Eyes">${fill("M146 156C152 142 168 138 184 146C178 158 162 164 146 156Z", coat.dark)}${fill("M154 153C158 146 168 144 176 148C172 155 162 158 154 153Z", coat.eye)}<ellipse cx="164" cy="150" rx="3.5" ry="5" fill="${coat.dark}"/><circle cx="166" cy="148" r="1.5" fill="#fff"/>
${fill("M94 146C96 133 108 128 120 134C119 146 106 152 94 146Z", coat.dark)}${fill("M99 144C101 137 108 133 115 136C114 143 107 147 99 144Z", coat.eye)}<ellipse cx="106" cy="140" rx="2.5" ry="4.5" fill="${coat.dark}"/></g></svg>`;
```

Three masses, back to front: a ruff, a round skull, and the muzzle, a box that starts between the eyes and comes out towards us and to the left, over the far cheek. Its top plane carries the coat colour to the nose, its side plane is pale, its underside is in shadow. The nose sits at the very end and lower than the eyes, the mouth runs back along the box to below the near eye, and the far eye is half hidden by the bridge.

Change the animal by the muzzle and ears: a wolf has a heavier box and shorter, wider ears; a shepherd the same with a stop, a step at the brow; a labrador has a broad, blunt box and ears that fold from the top of the skull and hang to the jaw; a bulldog's box is almost flat. Lengthen the muzzle by moving the nose group and the left ends of the three muzzle shapes together.

## Cat, three-quarter

```
const tabby = { base: "#8f8a86", shade: "#625d62", light: "#ece5dc", cool: "#c2b8b4", dark: "#2b272c", eye: "#b9c24a", pink: "#c98079" };
const cat = `<svg viewBox="0 0 340 340"><g id="Neck">${fill("M200 150" + fur([[240, 150], [272, 220], [290, 340]], 16) + "L84 340L104 230Z", tabby.shade)}</g>
<g id="Far ear">${fill("M78 104C70 74 72 46 80 26C104 38 124 56 134 78Z", tabby.shade)}${fill("M88 92C84 72 84 56 87 44C102 54 114 66 120 78Z", tabby.pink)}</g>
<g id="Head">${fill("M76 104C96 76 140 62 184 70C226 80 254 112 256 156" + fur([[256, 156], [254, 196], [230, 230], [192, 250]], 13) + "C160 262 120 262 98 246" + fur([[98, 246], [72, 216], [64, 180]], 10) + "C60 150 64 124 76 104Z", tabby.base)}
${fill("M226 100C250 122 256 150 254 196L230 230L192 250C164 260 136 262 114 254C164 246 200 222 212 184C220 156 228 130 226 100Z", tabby.shade)}</g>
<g id="Near ear">${fill("M162 72C176 44 200 24 226 14C238 44 240 84 230 120C214 94 192 78 162 72Z", tabby.base)}${fill("M184 74C194 54 206 42 220 34C228 56 228 78 224 100C214 88 200 78 184 74Z", tabby.pink)}</g>
<g id="Stripes">${fill("M100 80Q114 98 112 126Q98 108 100 80ZM122 70Q134 94 130 124Q116 100 122 70ZM146 68Q154 92 144 122Q134 96 146 68ZM256 152Q232 158 214 180Q226 154 256 152ZM255 188Q232 188 210 204Q226 180 255 188Z", tabby.dark)}</g>
<g id="Muzzle">${fill("M112 176C92 180 74 194 74 212C76 232 96 238 112 234C132 246 168 240 172 216C172 194 146 178 112 176Z", tabby.light)}${fill("M88 232C92 248 106 256 122 254C142 252 154 244 158 234C140 242 124 240 112 234Q100 238 88 232Z", tabby.cool)}</g>
<g id="Nose">${fill("M92 184Q104 178 118 184Q116 196 106 200Q96 196 92 184Z", tabby.pink)}<path d="M106 200V212Q98 224 84 218M106 212Q118 226 138 216" fill="none" stroke="${tabby.dark}" stroke-width="2.5" stroke-linecap="round"/></g>
<g id="Eyes">${fill("M136 160C142 136 172 128 190 146C184 166 158 176 136 160Z", tabby.dark)}${fill("M142 158C148 142 170 136 183 147C177 162 158 168 142 158Z", tabby.eye)}<ellipse cx="162" cy="152" rx="5" ry="11" fill="${tabby.dark}"/><circle cx="166" cy="146" r="2.5" fill="#fff"/>
${fill("M70 158C70 142 84 134 98 144C100 160 84 170 70 158Z", tabby.dark)}${fill("M74 156C76 144 86 140 94 147C94 158 84 164 74 156Z", tabby.eye)}<ellipse cx="83" cy="152" rx="3.5" ry="10" fill="${tabby.dark}"/><circle cx="85" cy="146" r="2" fill="#fff"/></g>
<g id="Whiskers"><path d="M136 214Q190 206 236 214M136 220Q186 222 226 238M84 212Q52 206 24 212M84 218Q56 222 34 234" fill="none" stroke="${tabby.light}" stroke-width="1.6" stroke-linecap="round"/></g></svg>`;
```

A cat is round where a fox is long: the muzzle is two small pads and a chin, barely in front of the face, and the big eyes sit halfway down. The pupils are slits in light, wide and round in the dark. Ears are as tall as the space between them. Stripes follow the skull and stop before the muzzle. A lion or tiger has smaller eyes set higher, a long broad nose and a heavy chin.

## Place and check

- `const art = draw({ parent, svg: fox, box });` fits it whole inside your `box` and returns `art.parts.Muzzle` and the rest. Redraw one part with `draw({ ...art.space, target: art.parts.Muzzle, svg })`.
- Listening, alert or afraid is all in the ears: turn each ear group about its base with `transform="rotate(angle x y)"`, and never by the same angle.
- Join the head to a body at the ruff. For the body, draw the chest and hips as two ovals, the chest deeper, hang the legs from them, and give the far legs the shade colour.
