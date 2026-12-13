---
name: manga
description: "Run when drawing manga or comics with editable panels, characters, effects and dialogue."
---

# Draw a page

Plan one action per panel. Follow the requested reading direction. In a right-to-left page start at the upper right, move left, then drop a row. Sketch the balloons first so the reader reaches the speaker before the reply. Keep a clear strip of paper between panels.

Mix a distant view to establish the setting, a gesture, an insert of the clue, a tight reaction and a wide reveal. Change the rhythm to fit the story. Give the foreground a heavier contour, fine interior lines and a few solid black shadows. Leave highlights white.

Read `manga-ink` for screentones, curved hatching, tracing art and ink detail.

## Draw with shapes

Reach for a shape before drawing coordinates. `shapes({query:"tree",category?})` lists detailed shapes and the parameters each one takes. Place one as a path: `{shape:{kind,at:[x,y],size,turn,flip,...params},fill:ink}`. `at` is its anchor, `size` its larger side, `turn` clockwise degrees, and `flip:true` mirrors it. `fill` recolours the ink and paper stays paper.

## A working panel

Adapt this script in `airdesign_execute`. It adds a slide. Use an existing slide id instead when adding to a page. For a new portrait deck only, start with `variables({size:{w:pageWidth,h:pageHeight}});`. Size affects the whole deck. Put each panel in its own frame. Its paths and text use local coordinates. The last path outlines the panel.

```
const slide = insert({ kind: "slide", fill: "background" });
const ink = "text", paper = "background";
const box = (x, y, w, h) => ({ x, y, w, h });
const panel = (name, area, paths, words = []) => {
  const parent = insert({ kind: "frame", name, parent: slide, box: area, clip: true });
  const { w, h } = area;
  const border = { name: "Border", d: "M1 1h" + (w-2) + "v" + (h-2) + "H1Z", stroke: ink, strokeWidth: 2 };
  const art = draw({ parent, name: name + " ink", paths: [...paths, border] });
  const letters = [];
  for (const line of words) {
    letters.push(insert({ parent, kind: "path", name: "Balloon", fill: paper, stroke: ink, strokeWidth: 2, textStyle: "caption", align: "center", alignV: "center", weight: "Bold", color: ink, lineHeight: 1.1, ...line }));
  }
  return { parent, art, letters };
};
const shade = (d, kind, pitch, width, endWidth = width, angle = 0) => ({
  name: "Tone", d, tone: { kind, pitch, width, endWidth, angle }, fill: ink
});
const burst = (d, center, radius, count, width, kind = "focus") => ({
  name: kind === "focus" ? "Focus lines" : kind, d, fill: ink, tone: { kind, center, radius, count, width }
});
const balloon = ({x,y,w,h}, [tx,ty], text, size) => {
  const cx=x+w/2, cy=y+h/2, a=Math.atan2((ty-cy)/h,(tx-cx)/w);
  const l=Math.min(x,tx), t=Math.min(y,ty), r=Math.max(x+w,tx), b=Math.max(y+h,ty);
  const W=r-l, H=b-t;
  const pt=(u,v)=>((u-l)/W)+" "+((v-t)/H);
  const rim=k=>pt(cx+w/2*Math.cos(k),cy+h/2*Math.sin(k));
  const d="M"+rim(a+.14)+"A"+w/2/W+" "+h/2/H+" 0 1 1 "+rim(a-.14)+"L"+pt(tx,ty)+"Z";
  return { d, text, size, box: box(l,t,W,H), padding: {
    l:x-l+w*.15, r:r-x-w+w*.15, t:y-t+h*.15, b:b-y-h+h*.15
  }};
};
const voice = (area, text, size, style) => {
  const { x, y, w, h } = area;
  const n = style === "radio" ? 24 : 13;
  const at = (i, r) => {
    const a = i*2*Math.PI/n;
    return (0.5+0.5*r*Math.cos(a))+" "+(0.5+0.5*r*Math.sin(a));
  };
  let d = "M"+at(0,0.88);
  for (let i = 0; i < n; i++) {
    if (style === "shout") d += "L"+at(i+0.5,1)+" "+at(i+1,0.88);
    else d += "Q"+at(i+0.5,style === "radio" ? 0.88+0.09*(i%2 ? 1 : -1) : 1.08)+" "+at(i+1,0.88);
  }
  return { d:d+"Z", text, size, box:area, padding:{l:w*.17,r:w*.17,t:h*.2,b:h*.2} };
};
const call = voice(box(324,16,212,166),"AI ĐÓ?",28,"radio");
const scene = panel("Signal",box(42,48,560,350),[
  shade("M0 0H560V224Q430 89 262 85T0 112Z","dots",12,7,1,12),
  burst("M4 4H556V346H4Z",[205,180],83,96,5),
  { name: "Lid", points: [[124,184,0],[190,145,11],[270,169,1]], fill: ink },
  { name: "Iris", d: "M175 151Q172 212 211 209Q238 204 231 151Q199 142 175 151Z", fill: ink },
  { name: "Light", d: "M187 163a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z", fill: paper },
  { d: "M147 204Q194 229 246 203", stroke: ink },
  { name: "Hatching", marks: [
    [[140,216,0],[193,231,1.8],[238,218,0]],
    [[160,238,0],[181,244,0.5],[205,244,0.5],[225,238,0]]
  ], between: 5, fill: ink },
], [call,balloon(box(20,245,126,94),[159,246],"Ơ…",28)]);
scene;
```

## Effects and marks

Pass a sixth argument to `burst`: burst (impact), flash (white star in black), shock (jagged rays), sparkle (stars) or gloom (hanging lines spanning twice the radius). The closed outline clips the rays. Radius keeps the centre clear and width sets the thick end. Leave quiet paper where the next balloon goes.

Add `{shape:{kind:"sweat",at:[x,y],size:36,turn:10},fill:ink}` at its centre, turned clockwise in degrees. Other kinds: vein, blush, heart, note, steam, zzz, exclaim, question, tears, sparkle and spiral.

## Draw a recurring character

Choose one distinctive hairline, eye shape and prop, and repeat them at every angle. In the wide shot the silhouette and pose alone should identify the character. In the medium shot turn the jaw and ear together and wrap locks around the skull. Use solid hair shadows with a broken band of tapered white reflections. Group folds toward a bent joint or tension point. A gripping hand shows its thumb on the far side of the object from the fingertips.

For an eye close-up draw the lid arc, let the upper lid cover the iris, then add a darker pupil, short radial strokes on the lower rim, the lashes' cast shadow and a sharp white reflection. Keep gaze and light consistent across both eyes. Set `burst` behind the face.

## Balloons and lettering

Each balloon carries live text. Recompute its padding with `balloon` when you resize it or move the tail. Put the tail tip halfway to the mouth. Use `voice` with "radio", "thought" or "shout" for ripples, scallops or spikes. Leave room for accents and break lines at phrases. Set sound effects on their own text layers or draw their outlines by hand. No letter may touch a balloon edge.

## Finish

- Repeat `panel` with a fresh box for each beat. Draw far scenery first, then silhouettes, ink, highlights and balloon outlines. Keep art inside the border. PowerPoint keeps the paths but drops frame clipping, so use PDF for a fixed page.
- Change words with `update({target:scene.letters[0],text:"Ở ĐÂY!"})`. Keep each panel's returned ids. To revise an ink layer use its id and `scene.art.space` as in `execute`.
- Check at phone width: essential contours stay at least one displayed pixel thick, faces and props stand clear of dense backgrounds. Inspect the page with `screenshot` before finishing.
