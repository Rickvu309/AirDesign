---
name: manga
description: "Run when drawing manga or comics with editable panels, characters, effects and dialogue."
---

# Draw a manga page

Each element is one line of data drawn as editable ink. Work in order.

1. **Plan** one beat per panel, 4 to 6 a page. The turn gets the largest panel.
2. **Lay out** with `page`: a plan of beats, one a row, then the reading direction. Beats are `establish` (a wide panel for the place), `talk` with `n` panels for an exchange, `action` (slanted gutters for speed), `reveal` for the turn, and `inset`, a small panel in the corner of the one before. `size:"big"` enlarges a row to the page edge, `"small"` shrinks it. Name the reading direction every time: `"ltr"` when the words are English or Vietnamese, `"rtl"` only for a Japanese-style page. Call `borders` after the art, before the words.
3. **Place** a `backdrop` behind each panel, in the setting the story names: street, alley, station, skyline, rooftop, oldTown (shophouses, lanterns), classroom, corridor, bedroom, livingRoom, kitchen, cafe, workshop (garage, hangar), shrine, park, countryside, forest, beach or riverside. Height 1.6 is eye level, 0.3 heroic, 20 bird's view; lens 20 dramatic, 50 calm; `time:"night"`. Never draw an object, animal, plant, vehicle or machine by hand before `shapes({query})` finds it by plain name (bicycle, lantern, cat, mech); `draw` places one with `{shape:{kind,at:[x,y],size,turn,flip:true}}`.
4. **Cast** each person once by name with their own face: `look: { name: "Mai", face: "soft", hair, hairInk, outfit }`, then `look: "Mai"` in later panels. Eight faces include soft, sharp, bold, young and fine. `build` sets the age: child, teen, adult or elderly (`hairInk:"tone"` for grey). Girls at school wear `"school"`, boys `"schoolboy"` or `"gakuran"`. Per beat change `pose` (45 names such as sprint, armsCrossed, think, bow), `view` (`turn` 0 faces the reader, 90 the profile), `shot` (face, bust, waist, knees, full), `expression`, `gaze` and `marks` (blush, sweat, anger, vein, tears, gloom). `touch` lays a palm on a cheek, shoulder or hand; `partnerHand` reaches a partner. A carried prop goes in a hand, never beside it: `holding:{right:"umbrella-open"}`. Turn faces toward the next panel. Draw a key action as one pose: `ride` (`with:"scooter"` or `"motorbike"`), `push`, `fallOff`, `sitOn`, `carry`, `shoulderBag`, `piggyback`, `hug` and `holdHands` (`partner:"Mai"`), `bowDeep`, `confess`, `confessLetter`, `kneel`, `reachOut`. A sword fight is one pose, `clash`, `parry` or `lunge` with `with:"katana"`, both fighters with crossed blades.
5. **Letter** with one `balloon` per line, read in order before its reply: speech, thought, shout, whisper, radio or narration. Stress the word a line turns on with `**word**`, even in given dialogue. `say` points the tail at a spot in panel fractions; aim beside the head so it never crosses hair or face. `then` joins a second balloon for the same speaker. Put a `sound-effect` at its source, clear of faces and balloons.
6. **Detail** with `draw`: `shade` screens an outline with dots, hatch or speed lines; `burst` fills it with focus, burst, flash, shock, sparkle or gloom rays around a clear centre.
7. **Check** with `screenshot` at reading size: faces clear of busy art, words clear of balloon edges, panels in order.

Read `manga-colour` for a colour, manhwa or webtoon page, and `manga-ink` for hand-drawn ink, screentones, hatching and tracing art.

## A page to adapt

Run this in `airdesign_execute`. It sets a portrait page size, so on an existing deck drop the `variables` line and use its size. `part` boxes are fractions of the panel; an inner edge follows a slanted side.

{{page}}
On a page, leave out the `variables({ size })` line, which would resize the file, and set `W` and `H` from `get().size`.

{{end}}
```
const W = 840, H = 1188, ink = "text", paper = "background";
variables({ size: { w: W, h: H } });
const slide = insert({ kind: "slide", fill: paper });
const page = (plan, dir, { margin = 30, gap = 12 } = {}) => {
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
  return insert({ kind: "path", name: "Border", parent: p.frame, box: { x: 0, y: 0, w: p.w, h: p.h }, d: p.d, stroke: ink, strokeWidth: 6 });
});
const part = (p, x, y, w, h) => {
  const t = p.h * y, q = p.q, at = (i, j, f) => Math.max(0, ...[t, t + p.h * h].map((v) => f(q[i][0] + (q[j][0] - q[i][0]) * v / p.h)));
  const l = x > 0 ? at(0, 3, (v) => v - p.w * x) : 0, r = x + w < 1 ? at(1, 2, (v) => p.w * (x + w) - v) : 0;
  return { x: p.w * x + l, y: t, w: p.w * w - l - r, h: p.h * h };
};
const add = (p, block, box, props) => insert({ kind: "block", block, parent: p.frame, box: part(p, ...box), ...props });
const say = (p, box, text, style, mouth, at = part(p, ...box)) => add(p, "balloon", box, { text, style,
  tail: mouth ? [p.w * (mouth[0] - box[0]) - (at.x - p.w * box[0]), p.h * (mouth[1] - box[1])] : [] });
const all = (p) => "M0 0H" + p.w + "V" + p.h + "H0Z";
const shade = (d, kind, pitch, width, endWidth = width, angle = 0) => ({ name: "Tone", d, fill: ink, tone: { kind, pitch, width, endWidth, angle } });
const burst = (d, center, radius, count, width, kind = "focus") => ({ name: "Effect", d, fill: ink, tone: { kind, center, radius, count, width } });
const panels = page([{ beat: "establish" }, { beat: "action", n: 2 }, { beat: "reveal", size: "big" }, { beat: "inset" }], "ltr");
const [p1, p2, p3, p4, p5] = panels;
add(p1, "backdrop", [0, 0, 1, 1], { setting: "street", camera: { height: 1.6, lens: 24 } });
draw({ parent: p1.frame, paths: [[0.48, 0.3], [0.88, 0.18], [0.93, 0.6]].map(([x, y], i) => ({ shape: { kind: "sakura-petal", at: [p1.w * x, p1.h * y], size: 30, turn: i * 70, seed: i }, fill: ink })) });
add(p1, "character", [0.5, 0.15, 0.3, 0.85], { look: { name: "Mai", face: "soft", hair: "ponytail", hairInk: "black", outfit: "school" }, pose: "run", view: { turn: -40 }, expression: "worried" });
draw({ parent: p2.frame, paths: [burst(all(p2), [p2.w * 0.7, p2.h * 0.7], p2.h * 0.25, 90, 6),
  { shape: { kind: "sweat", at: [p2.w * 0.4, p2.h * 0.75], size: 30, turn: -20 }, fill: ink }] });
add(p2, "character", [0.45, 0.4, 0.5, 0.6], { look: "Mai", shot: "bust", expression: "shocked", marks: ["sweat"] });
add(p3, "backdrop", [0, 0, 1, 1], { setting: "corridor", camera: { height: 1.2, lens: 20 } });
draw({ parent: p3.frame, paths: [shade(all(p3), "speed", 10, 2, 0.5, 180),
  { shape: { kind: "dust-puff-edge", at: [p3.w * 0.22, p3.h * 0.9], size: 110, direction: -1, intensity: 0.7 }, fill: ink }] });
add(p3, "character", [0.05, 0.1, 0.9, 0.9], { look: "Mai", pose: "sprint", view: { turn: 70 }, shot: "knees", expression: "determined" });
add(p4, "backdrop", [0, 0, 1, 1], { setting: "classroom", camera: { height: 1.4, lens: 28 } });
add(p4, "character", [0.02, 0.1, 0.42, 0.9], { look: { name: "Cô Lan", build: "elderly", face: "fine", hair: "short", hairInk: "tone" }, pose: "point", holding: { left: "book" }, view: { turn: 25 }, shot: "waist", expression: "angry" });
add(p4, "character", [0.4, 0.3, 0.2, 0.3], { look: { name: "Khoa", face: "sharp", hair: "short", outfit: "schoolboy" }, view: { turn: -30 }, shot: "bust", expression: "smile" });
add(p5, "character", [0.5, 0.12, 0.48, 0.88], { look: "Mai", shot: "bust", touch: "cheek", expression: "embarrassed", marks: ["blush"], gaze: [-0.6, 0.3] });
borders(panels);
say(p1, [0.03, 0.05, 0.3, 0.34], "Thứ Hai, 7 giờ 58.", "narration");
add(p1, "sound-effect", [0.15, 0.6, 0.3, 0.25], { text: "TẠCH TẠCH", arc: 10, grow: 1.4 });
say(p2, [0.02, 0.02, 0.96, 0.68], "TRỄ RỒI!", "shout", [0.42, 0.72]);
say(p4, [0.6, 0.04, 0.36, 0.38], "Mai! Lại **trễ** nữa à?", "speech", [0.32, 0.28]);
add(p4, "sound-effect", [0.02, 0.74, 0.22, 0.2], { text: "RẦM!", jitter: 0.5 });
const sorry = say(p5, [0.03, 0.04, 0.45, 0.66], "Dạ… em xin lỗi cô.", "whisper", [0.52, 0.5]);
({ slide, panels: panels.map((p) => p.frame), sorry });
```

## Revise

`update({target, props})` redraws a block in place: a new expression, pose or camera, or a translation such as `update({target: sorry, props: {text: "Sorry, ma'am."}})`; a balloon refits its words. PowerPoint drops masks, so export a finished page to PDF.
