---
name: manga-ink
description: "Run when inking manga: screentones, curved hatching, engraving and tracing art into editable paths."
---

# Ink a manga panel

These notes use the `shade`, `burst` and `panel` helpers from the panel script in `manga`. Read that first.

## Pens

On `d`, `points` or `marks`, set `pen` to `g-pen` for crisp tapers, `maru-pen` for fine lines, `brush` for bold sweeps, `dry-brush` for streaks, `marker` for even ink or `pencil` for grain. Set `strokeWidth` for weight and `seed` for texture. Point widths win.

## Screentones

Use `shade` with a closed SVG outline. Its `tone` draws only the texture. For paper underneath, paint the same outline first. To cut out a highlight, wind the inner contour the other way. A hatch stops short of the edge to keep its full width inside. Draw the perimeter separately above the texture.

Pitch is row spacing and width is line thickness or dot diameter, both in the art's coordinates. Set endWidth to fade from the first row to the last. Both widths must be smaller than pitch; one may be zero. Angle turns the pattern clockwise in degrees, fade included. At zero, rows run left to right and fade downward.

| Area                | Arguments for `shade`            |
| ------------------- | -------------------------------- |
| Sky fading to paper | `sky,"dots",8,5,0`               |
| Knit fabric         | `cuff,"diamonds",6,4,3,30`       |
| Rain on glass       | `windowPane,"dashes",12,1,2,70`  |
| Rough stone         | `cliff,"stipple",6,3,1`          |
| Cast shadow         | `shadow,"hatch",4,2,0.4,-35`     |
| Deep folds          | `coat,"crosshatch",5,1.4,0.5,30` |
| Wind pointing left  | `gust,"speed",6,3,1,180`         |

A screen starts at the outline's bounds. Use one compound path to match grain across pieces. In tight spots use solid ink and a tapered glint. Mixing dot pitches can cause bands. Hatching costs fewer layers. Stay under 10,000 marks per field.

## Engrave a surface

At thumbnail size, separate paper, midtones and black. Reserve the brightest edge for the story beat. Leave a sliver of paper between dark silhouettes. Step back after each pass. If the eye gets lost, lift the surrounding detail before adding more ink.

Bend hatching around the form, as the panel's Hatching does. Give `marks` a list of strokes, each a list of [x,y,width] points, and set `between` to the number of extra strokes between each pair. Equal counts pair by index. Unequal guides match by distance along each stroke, and the nearer ends pair. Put guides closer together in shadow. At a crease, end one field and start another. Keep under 10,000 points after expansion, with one fill.

Give dark materials different marks. Break a white reflection into short dashes on metal. Pull sweeping white tapers down a black fold. Split a feather into a shaft and two fans of fine barbs. Keep distant masonry pale and thin. Put the last sharp accents on the face.

## Strokes and fields

- Use `points` with widths for eyelashes, wind and folds. A zero width makes a fine tip. For a sharp corner switch to `d`.
- Use `marks` for separate, nonoverlapping SVG shapes with one paint, for example `{marks:["M12 30l8 -15","M18 30l8 -15"],stroke:ink,strokeWidth:1}`. Give each mark its own move command. Keep an outline and its holes in one string, holes wound the other way. Strokes that overlap and need their own opacity or gradient go on separate paths. Dense fields can span several layers; split a field that exceeds the input limit.
- Combine outlines with `{op:"union",of:[a,b]}`, or subtract, intersect or exclude. `{offset:4,join:"miter",of:a}` grows a shape or outlines a line; `{simplify:0.5,of:a}` drops points. `clip:{d,keep:"inside"}` on any path or tone keeps hatching inside hair.
- A tone or field of marks can return several ids. Put a field you plan to revise in its own drawing so you replace it whole, and set its fill or stroke explicitly.

## Trace existing ink

To convert approved art, use its stored image hash in this deck. To bring in a local sheet, get an `uploadLink`, POST the image bytes to its URL and use the returned hash. A reference for mood alone stays outside the drawing. Trace unlettered art and add live words separately.

Use `{trace:{image,box:area,size:960,threshold:128},fill:"text"}` in paths. The image fits centred inside area. Size sets the larger side in pixels (16–1600). Pixels darker than threshold (1–255) become ink on transparent paper. Start small. To keep shadow detail, trace the same image, box and size three times: threshold 191 with "text+66", 118 with "text+32", then 56 with "text". Use at most four passes per execution, and adjust to your scan.

To isolate a panel before resizing, add `crop:box(left,top,width,height)` in upright source pixels. Keep the finest line at least one trace pixel wide. For red and black art on white, trace `channel:"blue"` in red, then `channel:"red"` in black, which covers both. Try green for other palettes. Omit channel for brightness.

A trace makes editable contour tiles, and a dense page can use thousands of the deck's 5,000 layers. To keep editing fast, pack same-paint strokes into marks, or lower size or passes. Check fine gaps, gradients and tile edges at reading size and close up. For print, compare with the original at its intended size.
