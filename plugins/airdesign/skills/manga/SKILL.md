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
const dots = (area, pitch, radius, inside = () => true) => {
  const marks = [];
  for (let row = 0; (row+1)*pitch <= area.h; row++) {
    const y = area.y + (row+0.5)*pitch;
    for (let x = area.x + (row%2+1)*pitch/2; x+radius <= area.x+area.w; x += pitch) {
      if (inside(x,y)) marks.push("M"+(x-radius)+" "+y+"l"+radius+" "+(-radius)+" "+radius+" "+radius+" "+(-radius)+" "+radius+"Z");
    }
  }
  return { name: "Tone", marks, fill: ink };
};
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
const call = balloon(box(343,35,180,128),[335,190],"AI ĐÓ?",28);
const scene = panel("Signal",box(42,48,560,350),[
  dots(box(0,0,560,350),12,2,(x,y) => y < 90+x/4),
  burst(205,180,83,170,72),
  { name: "Lid", points: [[124,184,0],[190,145,11],[270,169,1]], fill: ink },
  { name: "Iris", d: "M175 151Q172 212 211 209Q238 204 231 151Q199 142 175 151Z", fill: ink },
  { name: "Light", d: "M187 163a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z", fill: paper },
  { d: "M147 204Q194 229 246 203", stroke: ink },
  call.outline
], [call.line]);
scene;
```

## Build the rest

- Repeat `panel` with a fresh box for each beat. Draw far scenery first, then silhouettes, ink, highlights and balloon outlines. Keep art inside the border. PowerPoint keeps the editable paths but drops frame clipping. Use PDF for a fixed page.
- Use `marks` for separate, nonoverlapping SVG shapes with one paint. Give each mark its own move command. Keep an outline and its holes in one string, with the holes wound in the opposite direction. Keep overlapping strokes that need separate opacity or gradients on separate paths. A long field can span several layers. Use smaller patches if it exceeds the input limit. For hatching use `{marks:["M12 30l8 -15","M18 30l8 -15"],stroke:ink,strokeWidth:1}`.
- For hatching, vary the lengths of short parallel lines with the form. For a dot screen keep one pitch, vary radius with shade and use the last argument of `dots` to select the area. Skip empty patches. Keep the radius below half the pitch. Check the page at reading size for distracting patterns.
- Use `points` with widths for eyelashes, wind and folds. A zero width makes a fine tip. For a sharp corner switch to `d`. Keep faces and important props separate from dense backgrounds.
- Point each tail toward its speaker. For a radio voice try a rippled outline. For a shout, alternate long and short rays around the words. Leave room for accents and use line breaks at phrases. Set sound effects on their own text layers, or draw expressive outlines by hand. Check that no letter touches a balloon edge.
- To change the words, use `update({target:scene.letters[0],text:"Ở ĐÂY!"})`. To revise one ink layer use its returned id and `scene.art.space` as in the `execute` guide. Keep the returned ids for each panel. A field of marks can return several ids. Put any field you plan to revise in its own drawing so you can replace it together. Set the fill or stroke explicitly for the whole field. Inspect the page with `screenshot` before finishing.
