---
name: manga
description: "Run when drawing manga or comics with editable panels, ink, screentones and dialogue."
---

# Draw a page

Plan one action per panel. Follow the requested reading direction. In a right-to-left page start at the upper right, move left, then drop a row. Sketch the balloons first so the reader reaches the speaker before the reply. Keep a clear strip of paper between panels.

Choose a distant view to establish the setting, a gesture, an insert of the clue, a tight reaction and a wide reveal. Change the rhythm to fit the story. Keep a character recognisable by repeating a hair part, collar, prop and eye shape at new angles. Give the foreground a heavier contour, fine interior lines and a few solid black shadows. Leave highlights white.

## A working panel

Adapt this script in `airdesign_execute`. It adds a slide. Use an existing slide id instead when adding to a page. For a new portrait deck only, start with `variables({size:{w:pageWidth,h:pageHeight}});`. Use the chosen page width and height for panel arithmetic. Size affects the whole deck. Put each panel in its own frame. Its paths and text use local coordinates. The last path outlines the panel.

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
    letters.push(insert({ parent, kind: "text", textStyle: "caption", align: "center", alignV: "center", weight: "Bold", color: ink, lineHeight: 1.1, ...line }));
  }
  return { parent, art, letters };
};
const shade = (d, kind, pitch, width, endWidth = width, angle = 0) => ({
  name: "Tone", d, tone: { kind, pitch, width, endWidth, angle }, fill: ink
});
const burst = (x, y, inner, outer, count) => {
  const marks = [];
  for (let i = 0; i < count; i++) {
    const angle = i*2*Math.PI/count;
    const at = (r, a) => Math.round(x+r*Math.cos(a))+" "+Math.round(y+r*Math.sin(a));
    marks.push("M"+at(inner*(1+i%5/15),angle)+"L"+at(outer,angle-0.009)+" "+at(outer,angle+0.009)+"Z");
  }
  return { name: "Focus lines", marks, fill: ink };
};
const balloon = (area, tail, text, size) => {
  const { x, y, w, h } = area;
  const cx = x+w/2, cy = y+h/2;
  const a = Math.atan2((tail[1]-cy)/h,(tail[0]-cx)/w);
  const rim = (b) => (cx+w*Math.cos(b)/2)+" "+(cy+h*Math.sin(b)/2);
  const d = "M"+rim(a+0.12)+"A"+w/2+" "+h/2+" 0 1 1 "+rim(a-0.12)+"L"+tail.join(" ")+"Z";
  return { outline: { name: "Balloon", d, fill: paper, stroke: ink, strokeWidth: 2 },
    line: { text, size, box: box(x+w*0.1,y+h*0.15,w*0.8,h*0.7) } };
};
const voice = (area, text, size, style) => {
  const { x, y, w, h } = area;
  const n = style === "radio" ? 24 : 13;
  const at = (i, r) => {
    const a = i*2*Math.PI/n;
    return (x+w*(0.5+0.5*r*Math.cos(a)))+" "+(y+h*(0.5+0.5*r*Math.sin(a)));
  };
  let d = "M"+at(0,0.88);
  for (let i = 0; i < n; i++) {
    if (style === "shout") d += "L"+at(i+0.5,1)+" "+at(i+1,0.88);
    else d += "Q"+at(i+0.5,style === "radio" ? 0.88+0.09*(i%2 ? 1 : -1) : 1.08)+" "+at(i+1,0.88);
  }
  return { outline: { name: "Balloon", d: d+"Z", fill: paper, stroke: ink, strokeWidth: 2 },
    line: { text, size, box: box(x+w*0.17,y+h*0.2,w*0.66,h*0.6) } };
};
const call = voice(box(324,16,212,166),"AI ĐÓ?",28,"radio");
const scene = panel("Signal",box(42,48,560,350),[
  shade("M0 0H560V224Q430 89 262 85T0 112Z","dots",12,7,1,12),
  burst(205,180,83,170,72),
  { name: "Lid", points: [[124,184,0],[190,145,11],[270,169,1]], fill: ink },
  { name: "Iris", d: "M175 151Q172 212 211 209Q238 204 231 151Q199 142 175 151Z", fill: ink },
  { name: "Light", d: "M187 163a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z", fill: paper },
  { d: "M147 204Q194 229 246 203", stroke: ink },
  call.outline
], [call.line]);
scene;
```

## Ink and light

Use `shade` with a closed SVG outline. Its `tone` draws only the texture. For paper underneath it, paint the same outline first. To cut out a highlight, wind the inner contour the other way. A hatch stops short of the edge to keep its full width inside. Draw the perimeter separately above the texture.

Choose pitch (row spacing) and width (line thickness or dot diameter) in the same coordinates as the art. Set endWidth for a fade from first to last row. Both widths must be smaller than pitch. One may be zero. Angle turns the pattern clockwise in degrees, including the direction of the fade. With zero angle, rows run left to right and fade downward.

| Area                | Arguments for the shade helper above |
| ------------------- | ------------------------------------ |
| Sky fading to paper | `sky,"dots",8,5,0`                   |
| Knit fabric         | `cuff,"diamonds",6,4,3,30`           |
| Rain on glass       | `windowPane,"dashes",12,1,2,70`      |
| Rough stone         | `cliff,"stipple",6,3,1`              |
| Cast shadow         | `shadow,"hatch",4,2,0.4,-35`         |
| Deep folds          | `coat,"crosshatch",5,1.4,0.5,30`     |
| Wind pointing left  | `gust,"speed",6,3,1,180`             |

The pattern starts at each outline's bounds. Use one compound outline for matching grain across disconnected pieces. Use a solid fill and a single tapered highlight for narrow areas where even one mark will not fit. Avoid layering two dot pitches, which can form distracting bands. Use hatch for large shadows. Dots cost more layers. Keep each field under 10,000 marks and check the page at reading size.

## Draw a recurring character

Choose one distinctive hairline, eye shape and prop. In the wide shot check that the silhouette and pose alone identify the character. In the medium shot turn the jaw and ear together and wrap locks around the skull. Use solid hair shadows with a broken band of tapered white reflections. Group folds toward a bent joint or tension point. Give a gripping hand a visible thumb on the opposite side of the object from the fingertips.

For an eye close-up start with the lid arc, let the upper lid cover the iris, then add a darker pupil, a lower rim of short radial strokes, a cast shadow from the lashes and a sharp white reflection. Keep the gaze and light direction consistent across both eyes. Set `burst` behind the face, centred on the point the reader should notice. Leave quiet paper where the next balloon will go.

## Build the rest

- Repeat `panel` with a fresh box for each beat. Draw far scenery first, then silhouettes, ink, highlights and balloon outlines. Keep art inside the border. PowerPoint keeps the editable paths but drops frame clipping. Use PDF for a fixed page.
- Use `marks` for separate, nonoverlapping SVG shapes with one paint. Give each mark its own move command. Keep an outline and its holes in one string, with the holes wound in the opposite direction. Keep overlapping strokes that need separate opacity or gradients on separate paths. A long field can span several layers. Use smaller patches if it exceeds the input limit. For hatching use `{marks:["M12 30l8 -15","M18 30l8 -15"],stroke:ink,strokeWidth:1}`.
- For hatching, vary the lengths of short parallel lines with the form. Alternate fine detail with flat, dark silhouettes so small panels stay legible.
- Use `points` with widths for eyelashes, wind and folds. A zero width makes a fine tip. For a sharp corner switch to `d`. Keep faces and important props separate from dense backgrounds.
- Use the `balloon` helper for speech. Place the tail tip halfway to the mouth. Use `voice` with "radio", "thought" or "shout" for ripples, scallops or spikes. Leave room for accents and use line breaks at phrases. Set sound effects on their own text layers, or draw expressive outlines by hand. Check that no letter touches a balloon edge.
- To change the words, use `update({target:scene.letters[0],text:"Ở ĐÂY!"})`. To revise one ink layer use its returned id and `scene.art.space` as in the `execute` guide. Keep the returned ids for each panel. A tone or field of marks can return several ids. Put any field you plan to revise in its own drawing so you can replace it together. Set the fill or stroke explicitly for the whole field. Inspect the page with `screenshot` before finishing.
