---
name: manga-colour
description: "Run when a manga page asks for colour: manhwa, webtoon, a full-colour action page or a system window."
---

# Draw a colour manga page

Read `manga` first for beats, cast, faces and lettering. A colour page keeps all of that and adds six things.

1. **One colour script a scene.** Pick fire, rain, gate, shadow, dusk or day and pass it as `light` to every backdrop, character, balloon and sound effect in that scene. The backdrop paints its sky, simple shapes, bokeh and vignette in the script, and each figure gets flat colour, a hard cel shadow and a rim in the same light, so no one looks pasted on. Never paint colour behind grey figures by hand.
2. **Lay out for drama.** One dominant panel fills 40% of the page or more: `size:"big"` bleeds it to the edge and `"small"` gives room back. Action rows get slanted gutters. Keep borders thin and gutters white. A window, a loud sound or a balloon may break a border: `over` inserts it on the slide above the panels.
3. **Spot blacks carry the page.** Under a `light`, hair, coats and shadow sides print true black. Give dark hair `hairInk:"black"`, and fill a tight crop's panel with ink behind the face.
4. **Crop tight for the beat.** `shot:"eyes"` or `"mouth"` crops to that one feature.
5. **Lock effects to the figure.** `fx` on a character draws streak, swoosh, slash, bolt, debris, burst, flash or eyes in the script; a slash follows the blade in `holding`, and eyes glow.
6. **Letter in colour.** A balloon `style:"dark"` is a black balloon for a menacing voice, `"caption"` a see-through narration box. A `sound-effect` with `fill:"scene"` fills in the script colour, and `style:"small"` is a quiet sound; the Sedgwick Ave Display face keeps Vietnamese marks. A `status-window` is the system message, `style:"notice"` or `"title"`, about a third of the page wide; wrap its key term in `**`.

## A colour page to adapt

Run this in `airdesign_execute`. On an existing deck leave out the `variables` line and use its size.

{{page}}
On a page, leave out the `variables({ size })` line, which would resize the file, and set `W` and `H` from `get().size`.

{{end}}
```
const W = 840, H = 1188, ink = "text", paper = "background", light = "gate";
variables({ size: { w: W, h: H } });
const slide = insert({ kind: "slide", fill: paper });
const page = (plan, dir, { margin = 44, gap = 22 } = {}) => {
  if (dir !== "rtl" && dir !== "ltr") throw new Error('page(plan, dir): dir is "rtl" (Japanese) or "ltr" (Vietnamese, Western)');
  const rows = plan.map((b, r) => {
    const n = b.n ?? 1, odd = r % 2, w = n < 3 ? [[1], [3, 2]][n - 1] : Array.from({ length: n }, (_, i) => 2 + (i % 2));
    return { share: b.beat === "action" || b.beat === "reveal" ? 4 : 3, w: odd ? [...w].reverse() : w, slant: b.beat === "action" ? (odd ? -24 : 24) : 0, bleed: b.size === "big", ...b, grow: { big: 1.6, small: 0.7 }[b.size] ?? 1 };
  });
  const lines = rows.filter((r) => r.beat !== "inset"), share = lines.reduce((t, r) => t + r.share * r.grow, 0);
  const tall = H - 2 * margin - gap * (lines.length - 1), cells = [];
  let top = margin;
  for (const row of rows) {
    if (row.beat === "inset") {
      const [a, b, c, d] = cells.at(-1).quad, w = Math.max((c[0] - d[0]) * 0.4, W * 0.3), h = Math.min((d[1] - a[1]) * 0.6, w * 0.7), y = d[1] - gap - h;
      const x = dir === "rtl" ? Math.max(a[0], d[0]) + gap : Math.min(b[0], c[0]) - gap - w;
      cells.push({ beat: "inset", quad: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });
      continue;
    }
    const side = row.bleed ? 0 : margin, wide = W - 2 * side, h = tall * row.share * row.grow / share, tilt = row.slant;
    const w = dir === "rtl" ? [...row.w].reverse() : row.w, sum = w.reduce((t, v) => t + v, 0), line = [];
    let x = side;
    w.forEach((v, i) => {
      const a = x + (i ? gap / 2 : 0), b = x + wide * v / sum - (i < w.length - 1 ? gap / 2 : 0);
      const s = i ? tilt : 0, e = i < w.length - 1 ? tilt : 0;
      line.push({ beat: row.beat, quad: [[a + s, top], [b + e, top], [b - e, top + h], [a - s, top + h]] });
      x += wide * v / sum;
    });
    cells.push(...(dir === "rtl" ? line.reverse() : line));
    top += h + gap;
  }
  return cells.map(({ beat, quad }, i) => {
    const xs = quad.map((q) => q[0]), x = Math.min(...xs), y = quad[0][1], w = Math.max(...xs) - x, h = quad[2][1] - y;
    const frame = insert({ kind: "frame", name: "Panel " + (i + 1), parent: slide, box: { x, y, w, h }, clip: true });
    const q = quad.map(([qx, qy]) => [qx - x, qy - y]), d = "M" + q.map(([qx, qy]) => [qx / w, qy / h]).join("L") + "Z";
    insert({ kind: "path", name: "Mask", parent: frame, box: { x: 0, y: 0, w, h }, d, fill: paper, mask: true });
    return { frame, x, y, w, h, d, q, beat };
  });
};
const borders = (panels) => panels.map((p, i, all) => {
  const host = p.beat === "inset" && all[i - 1];
  if (host) insert({ kind: "path", name: "Gutter", parent: host.frame, box: { x: p.x - host.x - 10, y: p.y - host.y - 10, w: p.w + 20, h: p.h + 20 }, d: "M0 0H1V1H0Z", fill: paper });
  return insert({ kind: "path", name: "Border", parent: p.frame, box: { x: 0, y: 0, w: p.w, h: p.h }, d: p.d, stroke: ink, strokeWidth: 3 });
});
const part = (p, x, y, w, h) => {
  const t = p.h * y, q = p.q, at = (i, j, f) => Math.max(0, ...[t, t + p.h * h].map((v) => f(q[i][0] + (q[j][0] - q[i][0]) * v / p.h)));
  const l = x > 0 ? at(0, 3, (v) => v - p.w * x) : 0, r = x + w < 1 ? at(1, 2, (v) => p.w * (x + w) - v) : 0;
  return { x: p.w * x + l, y: t, w: p.w * w - l - r, h: p.h * h };
};
const add = (p, block, box, props) => insert({ kind: "block", block, parent: p.frame, box: part(p, ...box), ...props });
const say = (p, box, text, style, mouth, at = part(p, ...box)) => add(p, "balloon", box, { text, style, light,
  tail: mouth ? [p.w * (mouth[0] - box[0]) - (at.x - p.w * box[0]), p.h * (mouth[1] - box[1])] : [] });
const over = (p, block, [x, y, w, h], props) => insert({ kind: "block", block, parent: slide, box: { x: p.x + p.w * x, y: p.y + p.h * y, w: p.w * w, h: p.h * h }, ...props });
const panels = page([{ beat: "establish", size: "big" }, { beat: "action", n: 2 }, { beat: "reveal", size: "small" }, { beat: "inset" }], "ltr");
const [p1, p2, p3, p4, p5] = panels;
add(p1, "backdrop", [0, 0, 1, 1], { setting: "street", time: "night", light, camera: { height: 0.3, lens: 18, tilt: 8 } });
add(p1, "character", [0.3, 0.55, 0.15, 0.45], { look: { name: "Khải", face: "sharp", hair: "messyMedium", hairInk: "black", outfit: "casual" }, view: { turn: 180 }, light });
add(p1, "character", [0.46, 0.5, 0.16, 0.5], { look: { name: "Hạ", face: "bold", hair: "ponytail", hairInk: "black", outfit: "coat" }, view: { turn: 160 }, light });
add(p2, "backdrop", [0, 0, 1, 1], { setting: "alley", time: "night", light, camera: { height: 1, lens: 20 } });
add(p2, "character", [0.05, 0.05, 0.9, 0.95], { look: "Hạ", pose: "lunge", holding: { right: "katana" }, view: { turn: 70 }, shot: "knees", expression: "determined", light, fx: ["slash", "streak"] });
draw({ parent: p3.frame, paths: [{ name: "Spot black", d: "M0 0H" + p3.w + "V" + p3.h + "H0Z", fill: ink }] });
add(p3, "character", [0, 0.15, 1, 0.7], { look: "Khải", shot: "eyes", expression: "determined", light, fx: ["eyes"] });
add(p4, "backdrop", [0, 0, 1, 1], { setting: "street", time: "night", light, camera: { height: 1.6, lens: 35, turn: 30 } });
add(p4, "character", [0.04, 0.12, 0.5, 0.88], { look: "Khải", shot: "bust", view: { turn: 20 }, expression: "shocked", marks: ["sweat"], light });
add(p5, "character", [0.3, 0.25, 0.7, 0.75], { look: "Hạ", shot: "face", view: { turn: -30 }, expression: "determined", light });
borders(panels);
say(p1, [0.04, 0.05, 0.42, 0.16], "Mười năm trước, những cánh cổng đầu tiên mở ra.", "caption");
over(p1, "sound-effect", [0.03, 0.26, 0.4, 0.3], { text: "Ù ÙÙ", fill: "scene", light, face: "Sedgwick Ave Display", slant: 12, grow: 1.3 });
over(p2, "sound-effect", [0.45, -0.1, 0.5, 0.3], { text: "XOẸT!", fill: "scene", light, face: "Sedgwick Ave Display", slant: 18, grow: 1.5, jitter: 0.4 });
say(p1, [0.6, 0.08, 0.36, 0.2], "**Con người** nhỏ bé…", "dark", [0.47, 0.3]);
say(p4, [0.5, 0.05, 0.46, 0.3], "Lần này mình phải **sống sót**.", "thought", [0.3, 0.3]);
over(p1, "status-window", [0.62, 0.8, 0.34, 0.3], { style: "notice", title: "Thông báo", text: "Nhiệm vụ mới: **Sống sót**\nqua cổng hạng D." });
say(p5, [0.03, 0.04, 0.5, 0.4], "Đừng rời đội hình.", "speech", [0.55, 0.5]);
({ slide, panels: panels.map((p) => p.frame) });
```

## Revise

`update({target, props})` redraws a block in place: a new script, expression or shot. Change `light` on every block of a scene together.
