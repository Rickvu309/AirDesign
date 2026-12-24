---
name: illustrate-hands
description: "Run before you draw a hand with `draw`: worked SVG of five hands you can copy, re-pose and recolour, gripping a phone, wrapped round a mug, tipping a jug by its handle, pinching a card and an open palm."
---

# Draw a hand

Do not draw a hand from memory. Copy the helpers and the nearest hand below into one `execute` script, then change its numbers. A finger is a row of joints, `[x, y, width]`, from root to tip, and `finger` turns the row into bone, bend, tip and shadow, so to re-pose a finger you move joints and never edit a curve.

## Helpers

Copy these whole. `ink` holds every colour of the skin. For deep skin use `{ skin: "#8d5637", shade: "#693a29", line: "#3a1d17", nail: "#b98367" }`. For any other skin keep the same steps: shade darker and redder, line much darker, nail lighter.

```
const ink = { skin: "#e8ac86", shade: "#c9805f", line: "#8a4636", nail: "#f3c7ab" };
const r = (v) => Math.round(v * 10) / 10;
const way = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
const smooth = (p, shut) => p.map((b, i) => {
  if (i === 0) return `M${r(b[0])} ${r(b[1])}`;
  const at = (n) => p[shut ? (n + p.length - 1) % (p.length - 1) : Math.min(p.length - 1, Math.max(0, n))];
  const a = p[i - 1], s = way(at(i - 2), b), e = way(a, at(i + 1)), k = way(a, b)[2] * 0.38;
  return `C${[a[0] + s[0] * k, a[1] + s[1] * k, b[0] - e[0] * k, b[1] - e[1] * k, b[0], b[1]].map(r).join(" ")}`;
}).join("");
const bones = (j) => j.flatMap((b, i) => i ? [[(j[i - 1][0] + b[0]) / 2, (j[i - 1][1] + b[1]) / 2, (j[i - 1][2] + b[2]) * 0.483], b] : [b]);
const edge = (j, k) => j.map((p, i) => {
  const v = way(p, j[i + 1] ?? p), u = i ? way(j[i - 1], p) : v, e = j[i + 1] ? v : u;
  const c = Math.max(0.8, Math.sqrt((1 + u[0] * e[0] + u[1] * e[1]) / 2)), t = way([0, 0], [u[0] + e[0], u[1] + e[1]]);
  return [p[0] - (t[1] * p[2] * k) / 2 / c, p[1] + (t[0] * p[2] * k) / 2 / c];
});
const cap = (j) => { const [a, b] = j.slice(-2), u = way(a, b); return [b[0] + (u[0] * b[2]) / 2, b[1] + (u[1] * b[2]) / 2]; };
const limb = (row, shut) => { const j = bones(row), s = shut ? [cap([...j].reverse())] : []; return smooth([...s, ...edge(j, 1), cap(j), ...edge(j, -1).reverse(), ...s], shut); };
const dark = (row) => {
  const j = bones(row), a = j[0], b = j.at(-1), k = (a[1] - b[1]) * 0.5 + (b[0] - a[0]) * 0.85 > 0 ? 1 : -1;
  const back = [edge(j, k)[0], ...edge(j, k * 0.35).slice(1)];
  return smooth([...edge(j, k), cap(j)]) + smooth([cap(j), ...back.reverse()]).replace(/^M[^C]+/, "") + "Z";
};
const fill = (d, color = ink.skin) => `<path d="${d}" fill="${color}"/>`;
const line = (d, w = 2) => `<path d="${d}" fill="none" stroke="${ink.line}" stroke-width="${w}" stroke-linecap="round"/>`;
const nail = (row, turn) => {
  const [a, b] = row.slice(-2), u = way(a, b), w = b[2], x = r(b[0] + w * (u[0] * 0.12 - u[1] * turn * 0.25)), y = r(b[1] + w * (u[1] * 0.12 + u[0] * turn * 0.25));
  return `<ellipse cx="${x}" cy="${y}" rx="${r(w * 0.34)}" ry="${r(w * (0.3 - Math.abs(turn) * 0.1))}" transform="rotate(${r(Math.atan2(u[1], u[0]) * 57.3)} ${x} ${y})" fill="${ink.nail}"/>`;
};
const finger = (row, turn, shut) => `<path d="${limb(row, shut)}" fill="${ink.skin}" stroke="${ink.line}" stroke-width="2" stroke-linecap="round"/>${fill(dark(row), ink.shade)}${turn === undefined ? "" : nail(row, turn)}`;
const cast = (clip, rows) => `<g clip-path="url(#${clip})"><path transform="translate(4 7)" d="${rows.map((row) => limb(row)).join("")}" fill="#1b2340" fill-opacity="0.28"/></g>`;
```

- `finger` takes `row`, `turn` and `shut`: `turn` from -1 to 1 slides the nail to one side; leave it out when we see the pad. `shut` true rounds the root too, for a fingertip that comes round an edge. Without it the root is open and unlined, so it melts into the palm.
- Light comes from the upper left. `finger` puts the shadow on the lower right by itself.
- `cast` lays the fingers' shadow on the thing they touch. That contact is what makes a grip hold.

## Grip a flat, upright thing, thumb free

Behind: the palm and the far part of each finger. Then the thing. Over it: the thumb with its fleshy root, and four short fingertips round the far edge.

```
const tips = [[223, 116, -6], [228, 146, -3], [225, 176, 0], [217, 203, 3]].map(([x, y, up], i) => [[x, y, 26 - i], [x - 17, y - 3 + up, 24 - i], [x - 30, y - 2 + up, 20 - i]]);
const thumb = [[96, 304, 66], [76, 244, 54], [72, 204, 42], [90, 156, 32], [118, 122, 26]];
const card = `<rect x="92" y="24" width="126" height="236" rx="14" fill="#26324d"/>`;
const phoneHand = `<svg viewBox="0 0 300 360"><defs><clipPath id="edge">${card}</clipPath></defs>
<g id="Palm">${tips.map(([[x, y]]) => finger([[170, y + 22, 26], [x + 1, y + 6, 25]])).join("")}
${fill("M106 362C104 344 72 336 64.7 314.4L120 190L216 200C222 240 222 262 214 286C206 312 200 330 200 362Z")}
${fill("M200 362C200 330 206 312 214 286C222 262 222 240 216 200L196 250C196 290 172 316 176 362Z", ink.shade)}
${line("M106 362C104 344 72 336 64.7 314.4M216 240C220 262 219 270 214 286C206 312 200 330 200 362")}</g>
<g id="Phone">${card}<rect x="99" y="32" width="112" height="220" rx="8" fill="#dfe8f5"/></g>
${cast("edge", [thumb, ...tips])}
<g id="Thumb">${finger(thumb, -0.5)}</g>
<g id="Fingers">${tips.map((row) => finger(row, 0.4, true)).join("")}</g></svg>`;
```

Change: the last two joints of `thumb` to tap or rest; `x` in `tips` to the thing's far edge plus 5; the rects for a book, card or tablet.

## Wrap round a cup, glass, pole or branch

Behind: the thumb. Then the cup. Over it: four fingers side by side, then the back of the hand over their roots.

```
const wrap = [[[226, 198, 28], [166, 194, 24], [130, 192, 21], [108, 196, 18]], [[230, 168, 30], [164, 164, 27], [116, 164, 24], [88, 169, 20]], [[230, 140, 31], [164, 132, 28], [114, 133, 25], [82, 139, 21]], [[226, 116, 30], [162, 102, 28], [120, 105, 24], [92, 112, 20]]];
const cup = "M66 40H190V236Q190 258 168 258H88Q66 258 66 236Z";
const cupHand = `<svg viewBox="0 0 330 300"><defs><clipPath id="cup"><path d="${cup}"/></clipPath></defs>
<g id="Thumb">${finger([[262, 170, 56], [228, 106, 36], [196, 84, 29], [150, 84, 24]])}</g>
<g id="Cup">${fill(cup, "#3e7f86")}${fill("M166 40H190V236Q190 258 168 258H150Q166 258 166 236Z", "#2c6068")}</g>
${cast("cup", wrap)}
<g id="Fingers">${wrap.map((row) => finger(row, -0.2)).join("")}</g>
<g id="Back">${fill("M206 104C226 92 246 108 262 126C278 142 300 152 330 156V234C300 232 276 232 258 226C240 222 220 220 206 212C214 204 214 188 210 182C216 174 216 160 210 154C216 146 214 132 208 127C212 120 210 110 206 104Z")}
${fill("M206 211C220 220 240 222 258 226C276 232 300 232 330 234V212C300 214 284 212 262 207C244 203 226 203 206 205Z", ink.shade)}
${line("M208 102C228 94 246 108 262 126C278 142 300 152 330 156M204 212C220 220 240 222 258 226C276 232 300 232 330 234")}
${line("M224 122q7 5 6 13M226 150q7 4 5 12M224 178q6 4 4 11", 1.5)}</g></svg>`;
```

Change: the tips' `x` so they stop inside the far side of the cup; on a thin pole bring the last joints back towards the hand. Rows run little finger to index, so each finger covers the one below it.

## Hold a handle and tip

Behind: the palm. Then the handle. Over it: four curled fingers whose knuckles face away from the arm, then the thumb pressing on top. Tip the hand and jug together with one `rotate`.

```
const curl = [[130, 206, 23, 40], [125, 179, 27, 50], [123, 149, 28, 55], [127, 121, 27, 52]].map(([x, y, w, l]) => [[x, y, w], [x + l * 0.5, y, w * 0.92], [x + l * 0.92, y + 5, w * 0.78]]);
const jugHand = `<svg viewBox="-40 -30 390 350"><g transform="rotate(-22 170 150)">
<g id="Palm">${fill("M172 118L250 126L340 130V208C300 210 276 216 250 222C222 230 190 232 168 218Z")}
${fill("M168 218C190 232 222 230 250 222C276 216 300 210 340 208V186C300 190 270 192 244 200C214 208 190 206 168 196Z", ink.shade)}
${line("M340 208C300 210 276 216 250 222C222 230 190 232 168 218")}</g>
<g id="Jug"><path d="M60 84H122Q150 84 150 112V200Q150 228 122 228H60" fill="none" stroke="#3e7f86" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><rect x="-20" y="60" width="90" height="190" rx="12" fill="#3e7f86"/></g>
<g id="Fingers">${curl.map((row) => finger(row, 0.4, true)).join("")}</g>
<g id="Thumb">${finger([[262, 146, 62], [232, 142, 56], [204, 110, 41], [170, 91, 31], [136, 94, 25]], 0.3)}
${fill("M250 140L266.1 115.3C296 123 316 128 340 130V170L268 152Z")}${line("M266.1 115.3C296 123 316 128 340 130")}</g></g></svg>`;
```

Change: the angle; the handle's path, keeping its bar at x 150, under the middle of the fingers; for a bag or bucket turn everything by 90.

## Pinch a thin edge

Behind: little, ring and middle fingers in a fan, each a little more open. Then the palm and index, the thing, and the thumb on top. Thumb and index tips meet on opposite sides of one point.

```
const fan = [[[232, 140, 30], [210, 64, 25], [182, 30, 22], [160, 18, 18]], [[222, 136, 32], [190, 54, 28], [152, 32, 24], [126, 34, 20]], [[212, 130, 32], [164, 62, 29], [124, 60, 25], [100, 78, 20]]];
const pinchHand = `<svg viewBox="-20 0 350 312"><g id="Fan">${fan.map((row) => finger(row, 0)).join("")}</g>
<g id="Palm">${fill("M204 150C222 94 244 112 254 138C268 164 300 200 330 226L272 312C262 300 250 292 236 272L190 190Q186 166 204 150Z")}
${line("M239 114Q248 124 254 138C268 164 300 200 330 226M206 148Q186 162 190 186M238 276C250 292 260 298 272 312")}</g>
<g id="Index">${finger([[226, 144, 40], [158, 86, 30], [117, 96, 25], [97, 128, 20]])}</g>
<g id="Card">${fill("M98 124L10 90L-14 166L76 200Z", "#f4e6c8")}</g>
<g id="Thumb">${finger([[262, 250, 76], [186, 206, 43], [136, 176, 32], [104, 146, 25]], 0.4)}</g></svg>`;
```

Change: the card for a needle, seed, coin, thread or pen. Move both tips by the same amount when the thing is thicker.

## Open palm

Wave, offer, show or count. `rotate` the whole hand 70 to 90 for a palm held out flat.

```
const spread = [[[106, 206, 30], [84, 150, 26], [75, 124, 23], [69, 104, 19]], [[130, 192, 32], [118, 118, 29], [113, 88, 25], [110, 64, 20]], [[157, 188, 33], [155, 106, 30], [154, 74, 26], [153, 50, 21]], [[184, 194, 32], [194, 120, 29], [199, 90, 25], [203, 66, 20]]];
const openHand = `<svg viewBox="0 0 300 362"><g id="Fingers">${spread.map((row) => finger(row)).join("")}
${line("M75 153q10-1 20-7M67 127q8-1 15-6M106 120q12 2 23-2M103 89q10 1 19-2M142 107q13 3 26 0M143 75q11 2 22 0M182 118q11 4 24 4M189 88q10 3 20 3", 1.4)}</g>
<g id="Thumb">${finger([[158, 322, 84], [202, 264, 64], [232, 228, 42], [252, 198, 33], [264, 172, 25]])}</g>
<g id="Palm">${fill("M91 206Q104 176 114 184Q128 166 143 174Q156 160 170 174Q186 166 199.9 196C203 208 208 217 218 213C214 236 212 262 202 290L191.5 347.4Q188 354 188 362H112C114 320 98 290 94 250Z")}
${fill("M191.5 347.4Q188 354 188 362H160C162 338 178 314 206 288L198 332Z", ink.shade)}
${line("M91.2 211C90 224 92 238 94 250C98 290 114 320 112 362M199.9 196C203 208 208 217 217 214M191.5 347.4Q188 354 188 362")}
${line("M106 236Q142 234 184 204M108 262Q152 262 180 232C158 254 150 290 158 326", 1.5)}</g></svg>`;
```

## Place and check

- `const art = draw({ parent, svg: cupHand, box });` fits it whole inside your `box` and returns `art.parts.Thumb` and the rest. Redraw one part with `draw({ ...art.space, target: art.parts.Thumb, svg })`, its `svg` made by `finger`.
- Turn or mirror a hand inside a scene with `<g transform="translate(700 80) scale(-1 1)">`. The shadow then falls the other way, so mirror before you light the scene. Put two hands in one svg only after giving their ids different names.
- A hand is as long as the face from chin to hairline. In a small figure, under 60 pixels, drop nails and creases and draw the fingers as one mass with the thumb apart.
- Every finger keeps its length: root to second joint about 1, then 0.7, then 0.5. Neighbouring tips never line up.
- To join a sleeve, draw the cuff over the wrist's cut end, a little wider than it. `illustrate-people` has the arm.
