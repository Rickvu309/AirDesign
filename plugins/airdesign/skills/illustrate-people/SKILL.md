---
name: illustrate-people
description: "Run before you draw a person with `draw`: worked SVG to copy and re-pose, an arm in a sleeve joined to a relaxed hand, a three-quarter head, a profile, a standing and a leaning figure."
---

# Draw a person

Copy the helpers and the nearest drawing into one `execute` script, then change its numbers. A limb is a row of joints, `[x, y, width]`, from root to tip, and `piece` draws it with one shadow, so you pose by moving joints. Light comes from the upper left.

## Helpers

```
const ink = { skin: "#e8ac86", shade: "#c9805f", line: "#8a4636", hair: "#3a2a2c", sheen: "#5c4442" };
const cloth = { top: "#e2b04a", topShade: "#b9822f", legs: "#34506b", legsShade: "#243a52", shoe: "#2a2430" };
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
const line = (d, w = 2, color = ink.line) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const piece = (row, color = ink.skin, shade = ink.shade) => fill(limb(row, true), color) + fill(dark(row), shade);
const finger = (row) => `<path d="${limb(row)}" fill="${ink.skin}" stroke="${ink.line}" stroke-width="2" stroke-linecap="round"/>${fill(dark(row), ink.shade)}`;
```

## Arm, sleeve and relaxed hand

```
const arm = [[84, 70, 104], [92, 180, 92], [104, 296, 84], [210, 318, 74], [284, 324, 62]];
const droop = [[[396, 352, 21], [430, 372, 19], [444, 394, 17], [444, 412, 14]], [[402, 346, 24], [444, 364, 22], [462, 390, 19], [463, 414, 16]], [[404, 338, 25], [454, 354, 23], [477, 382, 20], [480, 408, 17]], [[398, 328, 26], [450, 338, 23], [480, 362, 20], [490, 388, 17]]];
const armHand = `<svg viewBox="0 0 520 440"><g id="Hand">${droop.map(finger).join("")}
${fill("M290 300C330 300 370 304 404 315C412 326 410 350 392 362C360 364 330 356 290 352Z")}
${line("M300 300C330 300 370 304 402 315")}${finger([[318, 338, 38], [362, 362, 30], [396, 384, 23], [420, 396, 18]])}</g>
<g id="Sleeve">${piece(arm, cloth.top, cloth.topShade)}
${fill("M136 262C122 268 104 268 84 256C104 276 126 278 146 270C140 284 126 296 104 304C130 302 150 290 158 274Z", cloth.topShade)}
${fill("M52 150C70 166 96 172 122 164C98 180 70 176 52 150Z", cloth.topShade)}</g>
<g id="Cuff">${fill("M288 291L322 292Q334 326 324 362L288 360Q280 326 288 291Z", cloth.top)}${fill("M324 362L288 360Q284 348 284 336Q306 346 329 338Q328 352 324 362Z", cloth.topShade)}${line("M288 291Q280 326 288 360", 2, cloth.topShade)}</g></svg>`;
```

The sleeve covers the hand's wrist and the cuff closes the join. Folds fan out from the inside of the elbow. To re-pose, move the elbow and wrist in `arm`, move the fold shapes with the elbow, and keep shoulder to elbow a little longer than elbow to wrist. To use a hand from `illustrate-hands`, wrap its parts in a `g` whose `transform` puts the cut wrist inside the cuff.

## Three-quarter head

```
const turnedHead = `<svg viewBox="0 0 300 340"><g id="Neck">${fill("M130 214L210 156C202 226 200 270 214 340H114C132 306 136 260 130 214Z")}${fill("M130 236L210 156C202 226 200 270 214 340H176C172 300 158 270 131 254Z", ink.shade)}</g>
<g id="Back hair">${fill("M150 26C216 20 250 66 246 128C244 170 232 200 206 214L190 190L180 130Z", ink.hair)}</g>
<g id="Face">${fill("M92 84C82 104 78 120 80 132C84 140 86 146 84 154C78 166 77 174 80 184C84 200 86 214 92 226C100 242 122 246 136 239C162 228 184 212 192 192L206 140C200 80 130 50 92 84Z")}
${fill("M172 96C176 130 182 150 172 172C162 192 150 206 146 235C170 224 184 212 192 192L206 140Z", ink.shade)}${line("M140 238C164 227 184 212 192 192")}</g>
<g id="Ear">${fill("M188 146C196 132 214 136 212 154C210 170 200 184 190 180Z")}${line("M194 152Q204 146 204 156Q202 168 196 170")}</g>
<g id="Eyes">${fill("M88 153Q98 142 111 153Q100 160 88 153Z", "#fbf3ea")}${fill("M134 154Q150 141 168 155Q152 163 134 154Z", "#fbf3ea")}
<ellipse cx="98" cy="152" rx="5.5" ry="6.5" fill="${ink.hair}"/><ellipse cx="148" cy="153" rx="7" ry="7" fill="${ink.hair}"/>
${line("M87 153Q97 142 108 150M133 153Q150 139 170 155", 3.5, ink.hair)}${line("M86 134Q98 127 110 133M132 133Q150 124 170 136", 5, ink.hair)}</g>
<g id="Nose">${fill("M114 146C112 162 98 176 97 184C100 192 114 192 124 188C126 180 118 170 114 146Z", ink.shade)}${fill("M112 146C108 162 97 174 96 182C100 188 110 186 116 182C116 172 112 160 112 146Z")}${line("M99 189Q108 194 122 189")}</g>
<g id="Mouth">${fill("M96 208Q104 202 110 205Q120 202 134 208Q120 219 108 218Q100 216 96 208Z", "#b9604f")}${line("M95 208Q112 211 135 207")}</g>
<g id="Hair">${fill("M88 98C74 60 108 22 156 24C214 24 240 64 236 116C232 140 220 146 212 146C206 128 196 134 190 146C184 128 182 108 170 90C146 98 110 98 88 98Z", ink.hair)}${line("M112 62C136 46 176 46 200 72", 6, ink.sheen)}</g></svg>`;
```

The face's middle line runs from brow to chin nearer the far cheek, so the far eye is two thirds as wide as the near one and the nose tip almost meets the far cheek. Eyes sit halfway down the whole head, the ear level from brow to nose. To change the person, change the hair outline, brows, nose width and jaw.

## Profile

```
const profile = `<svg viewBox="0 0 300 340"><g id="Neck">${fill("M112 238L222 160C214 226 212 280 224 340H124C128 306 126 270 112 238Z")}${fill("M112 240L222 160C214 226 212 280 224 340H184C178 300 156 274 121 266Z", ink.shade)}</g>
<g id="Face">${fill("M120 50C98 66 90 88 90 108C90 118 86 122 87 130C91 138 90 142 86 150C80 162 70 174 66 183C66 191 76 193 84 194C84 200 77 203 77 209C78 213 83 213 84 215C80 219 80 225 86 229C82 238 84 252 98 256C124 260 160 246 184 214L214 130Z")}
${fill("M150 110C152 150 150 176 132 204C122 220 118 238 122 256C148 252 168 236 184 214L214 130Z", ink.shade)}${line("M114 257C146 255 170 236 184 212")}</g>
<g id="Ear">${fill("M172 150C178 134 200 136 198 156C196 172 186 188 176 184Z")}${line("M180 154Q190 146 190 158Q188 172 181 174")}</g>
<g id="Features">${fill("M94 146Q104 142 118 152Q106 158 96 156Z", "#fbf3ea")}<ellipse cx="100" cy="150.5" rx="4" ry="6.5" fill="${ink.hair}"/>${line("M92 145Q104 141 121 153", 3.5, ink.hair)}${line("M90 126Q104 119 122 129", 5, ink.hair)}
${line("M96 180Q99 188 93 192")}${fill("M77 209Q84 203 102 211Q92 222 84 220Q80 217 84 214Z", "#b9604f")}${line("M83 212Q94 211 104 212")}</g>
<g id="Hair">${fill("M96 84C96 44 140 18 186 26C240 34 258 84 246 132C240 166 230 184 210 194C200 186 190 170 186 150C182 140 176 142 172 148C166 140 164 122 160 104C140 104 112 100 96 84Z", ink.hair)}${line("M134 56C160 42 200 50 220 82", 6, ink.sheen)}</g></svg>`;
```

The skull is as deep as the head is tall, the face a wedge in front. The ear sits just behind the middle, the neck leans forward from the back of the skull, and the eye is a wedge set well back from the bridge of the nose.

## Standing

```
const standing = `<svg viewBox="0 0 260 480"><g id="Far arm">${piece([[92, 112, 34], [66, 168, 26], [84, 226, 20]], cloth.top, cloth.topShade)}${piece([[84, 226, 15], [96, 240, 17]])}</g>
<g id="Legs">${piece([[108, 236, 52], [94, 338, 36], [78, 440, 24]], cloth.legs, cloth.legsShade)}${piece([[146, 238, 56], [150, 344, 38], [140, 446, 25]], cloth.legs, cloth.legsShade)}</g>
<g id="Shoes">${fill("M66 436H92L90 456H46C44 448 56 444 66 436Z", cloth.shoe)}${fill("M128 442H154L156 464H116C116 454 122 450 128 442Z", cloth.shoe)}</g>
<g id="Neck">${fill("M116 62H142V96H112Z", ink.shade)}</g>
<g id="Torso">${fill("M112 88C100 92 84 94 78 106C82 140 90 160 88 190C84 210 82 228 80 246C110 256 150 256 176 246C174 220 166 200 168 176C172 150 182 130 186 102C176 90 156 90 144 86C136 98 120 98 112 88Z", cloth.top)}
${fill("M186 102C182 130 172 150 168 176C166 200 174 220 176 246C160 252 146 253 132 253C150 220 140 180 152 150C158 130 160 110 186 102Z", cloth.topShade)}</g>
<g id="Near arm">${piece([[191, 236, 16], [190, 256, 20], [184, 274, 13]])}${piece([[174, 108, 36], [194, 172, 28], [191, 236, 21]], cloth.top, cloth.topShade)}</g>
<g id="Head">${fill("M106 30C104 50 106 66 120 74C132 80 146 70 150 52L152 30Z")}${fill("M150 28L150 52C146 70 134 79 124 76C140 62 138 46 140 30Z", ink.shade)}${fill("M104 40C98 16 116 6 132 8C152 8 162 24 154 50C148 46 148 36 144 30C132 34 112 28 104 40Z", ink.hair)}</g></svg>`;
```

Shoulders at 100, elbows 170, crotch and wrists 240, knees 342, soles 460. The shoulder line drops one way and the hips the other. The leg that carries the weight stands with its heel under the neck. After moving a joint, pull the torso edge that meets it.

## Leaning

```
const leaning = `<svg viewBox="0 0 290 480"><g id="Far leg">${piece([[196, 238, 50], [222, 340, 34], [250, 434, 23]], cloth.legsShade, cloth.legsShade)}${fill("M240 428L264 432L262 456H218C218 446 232 442 240 428Z", cloth.shoe)}</g>
<g id="Far arm">${piece([[122, 120, 30], [74, 176, 24], [38, 208, 18]], cloth.topShade, cloth.topShade)}${piece([[38, 208, 13], [18, 212, 13]])}</g>
<g id="Counter">${fill("M0 218H118V238H0Z", "#8c5a3c")}${fill("M0 238H100V480H0Z", "#b98056")}</g>
<g id="Near leg">${piece([[186, 238, 58], [180, 342, 38], [194, 440, 25]], cloth.legs, cloth.legsShade)}${fill("M182 436H208L208 460H160C160 450 174 448 182 436Z", cloth.shoe)}</g>
<g id="Neck">${fill("M106 64L130 54L142 100L118 108Z", ink.shade)}</g>
<g id="Torso">${fill("M116 98C104 112 108 134 122 158C136 182 152 206 156 244C176 256 200 254 216 242C220 206 206 166 186 132C172 108 146 88 116 98Z", cloth.top)}
${fill("M122 158C136 182 152 206 156 244C176 256 200 254 216 242C216 220 212 200 206 180C190 214 160 210 122 158Z", cloth.topShade)}</g>
<g id="Near arm">${piece([[62, 210, 15], [40, 212, 16], [24, 214, 10]])}${piece([[144, 122, 38], [124, 200, 30], [62, 208, 20]], cloth.top, cloth.topShade)}</g>
<g id="Head">${fill("M84 26C80 34 80 38 80 42C76 50 72 54 73 57C78 60 78 64 79 72C86 80 104 78 118 66L132 36Z")}${fill("M108 34C108 52 100 64 92 77C104 76 112 72 118 66L132 36Z", ink.shade)}${fill("M82 30C80 8 110 0 128 12C144 24 142 50 128 62C122 58 122 50 116 46C108 38 104 34 82 30Z", ink.hair)}</g></svg>`;
```

A lean needs something that holds it: the forearm lies on the counter, the hips stay behind the hands, and the feet stay behind the hips. For a wall, put the shoulder on it and the feet a step away.

## Place and check

- `const art = draw({ parent, svg: standing, box });` fits it whole inside your `box`. Then redraw one part with `draw({ ...art.space, target: art.parts["Near arm"], svg })`, its `svg` made by `piece`.
- Deep skin: `{ skin: "#8d5637", shade: "#693a29", line: "#3a1d17", hair: "#1c1618", sheen: "#43302e" }`, with lips `#7d3a35`.
- The figures are a block-in. Drawn large, they need hands from `illustrate-hands` and one of the heads above.
