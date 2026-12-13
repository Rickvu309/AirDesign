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

Pass a sixth argument to the `burst` helper above. Use burst (impact), flash (white star in black), shock (jagged rays), sparkle (stars) or gloom (hanging lines spanning twice the radius).

Add `{mark:{kind:"sweat",at:[x,y],size:36,turn:10},fill:ink}` at its centre. Turn clockwise in degrees. Also vein, blush, heart, note, steam, zzz, exclaim, question, tears, sparkle or spiral.

A screen starts at the outline's bounds. Use a compound path to match grain across pieces. In tight spots use solid ink and a tapered glint. Mixing dot pitches can cause bands. Hatching costs fewer layers. Stay under 10,000 marks per field.

## Engrave a surface

At thumbnail size, separate paper, midtones and black. Reserve the brightest edge for the story beat. Leave a sliver of paper between dark silhouettes. Step back after each pass. If the eye disappears, lift the surrounding detail before adding more ink.

Bend hatching around the form. See Hatching above. Give `marks` a list of strokes, each with [x,y,width] points. Set `between` to the number of extra strokes between each pair. Equal counts pair by index. Unequal guides match by distance along each stroke. The nearer ends pair automatically. Put guides closer together in shadow. At a crease, end one field and start another. Keep under 10,000 points after expansion and use a common fill.

Give dark materials different marks. Break a white reflection into short dashes on metal. Pull sweeping white tapers down a black fold. Split a feather into a shaft and two fans of fine barbs. Keep distant masonry pale and thin. Put the last sharp accents on the face.

## Trace existing ink

For a requested conversion of approved art, use its stored image hash in this deck. To bring in a local sheet, get an `uploadLink`, POST the image bytes to its URL and use the returned image hash. A reference for mood alone stays outside the drawing. Trace unlettered art and add live words separately.

Use `{trace:{image,box:area,size:960,threshold:128},fill:"text"}` in paths. The image fits centred inside area. Size sets the larger dimension in pixels (16–1600). Pixels darker than threshold (1–255) become ink on transparent paper. Start small. To keep shadow detail, use the same image, box and size in three paths, painting threshold 191 with "text+66", 118 with "text+32", then 56 with "text". Use at most four passes per execution. Adjust to your scan.

To isolate a panel before resizing, add `crop:box(left,top,width,height)` to trace in upright source pixels. Keep the finest line at least one trace pixel wide. For red and black art on white, trace `channel:"blue"` in red, then `channel:"red"` in black. Black covers both passes. Try green for other palettes. Omit channel for brightness.

Traces produce editable contour tiles. Dense pages can use thousands of the deck's 5,000 layers. For a screenshot without an open AirDesign tab, keep the whole slide within 1,500 layers. Group same-paint strokes into marks, or reduce size or passes. Check fine gaps, gradients and tile edges at reading size and close up. For print, compare with the original at the intended size.

## Draw a recurring character

Choose one distinctive hairline, eye shape and prop. In the wide shot check that the silhouette and pose alone identify the character. In the medium shot turn the jaw and ear together and wrap locks around the skull. Use solid hair shadows with a broken band of tapered white reflections. Group folds toward a bent joint or tension point. Give a gripping hand a visible thumb on the opposite side of the object from the fingertips.

For an eye close-up start with the lid arc, let the upper lid cover the iris, then add a darker pupil, a lower rim of short radial strokes, a cast shadow from the lashes and a sharp white reflection. Keep the gaze and light direction consistent across both eyes. Set `burst` behind the face. The closed outline clips the rays. Radius reserves clear space around the centre. Width sets the thick end. Leave quiet paper where the next balloon will go.

## Build the rest

- Repeat `panel` with a fresh box for each beat. Draw far scenery first, then silhouettes, ink, highlights and balloon outlines. Keep art inside the border. PowerPoint keeps the editable paths but drops frame clipping. Use PDF for a fixed page.
- Use `marks` for separate, nonoverlapping SVG shapes with one paint. Give each mark its own move command. Keep an outline and its holes in one string, with the holes wound in the opposite direction. Keep overlapping strokes that need separate opacity or gradients on separate paths. Dense fields can span several layers. Use smaller patches if it exceeds the input limit. For hatching use `{marks:["M12 30l8 -15","M18 30l8 -15"],stroke:ink,strokeWidth:1}`.
- Check again at phone width. Keep essential contours at least one displayed pixel thick.
- Use `points` with widths for eyelashes, wind and folds. A zero width makes a fine tip. For a sharp corner switch to `d`. Keep faces and important props separate from dense backgrounds.
- Each balloon carries live text. Recompute its padding with `balloon` when resizing or moving the tail. Place the tail tip halfway to the mouth. Use `voice` with "radio", "thought" or "shout" for ripples, scallops or spikes. Leave room for accents and use line breaks at phrases. Set sound effects on their own text layers, or draw expressive outlines by hand. Check that no letter touches a balloon edge.
- To change the words, use `update({target:scene.letters[0],text:"Ở ĐÂY!"})`. To revise one ink layer use its returned id and `scene.art.space` as in the `execute` guide. Keep the returned ids for each panel. A tone or field of marks can return several ids. Put any field you plan to revise in its own drawing so you can replace it together. Set the fill or stroke explicitly for the whole field. Inspect the page with `screenshot` before finishing.
