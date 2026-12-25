---
name: ad
description: "Run when making an ad: the brief, six ideas, the headline, one picture, the photo, and the look a client takes."
---

# Ad

## 1. The brief, in five lines

Write them down, short: who meets this ad and in what moment; the one promise, with no "and" in it; the proof the material gives; the tension, which is what this person feels, wastes, fears or puts up with today; the next step. Then list every fact given, word for word. The promise is rarely the feature: 24-hour battery is a feature, not carrying a charger is the promise.

An ad may exaggerate in a way nobody takes literally. It never invents a price, a discount, a date, a review, a rating, an award, a claim, a comparison, a logo or a scarcity the person did not give.

## 2. Six ideas before any layout

Write six ideas, each one line: what is seen, what is read, and why the two need each other. Take each from a different device:

- **Consequence**: show what happens because of the product, taken too far. Earplugs: a drum kit with cobwebs.
- **Swap**: one thing in the scene is replaced by another that shares its shape. An onion as a teardrop.
- **Scale**: the product or a tiny detail at a size it never has, or the whole world small beside it.
- **Type acts**: the words do what they say: they sink, melt, get cut, hide behind the product, run out of room, wait at the bottom. This needs no photo and suits you best.
- **Absence**: what is missing is the point: a gap, a blank, a crossed-out line, a nearly empty page.
- **Pattern broken**: many of the same, one different.
- **Side by side in one frame**: the old way against the new, or the price against what it replaces, where the difference in size or amount is the picture, drawn to scale and seen at a glance.
- **Seen from the product**: the product, or the person who dislikes it, speaks.
- **The offer made physical**: half price is half of something, free is a price tag with nothing on it, an opening is a door, a ribbon or a first bite.
- **The claim seen**: the proof happens in the picture, so nobody has to believe a number. A waterproof bag holds a goldfish.

Drop an idea when a rival could sign it with their own name, when it needs explaining, when it needs a picture you do not have and cannot draw cleanly, or when it is only a mood. A joke must land on the product. Choose the one a passer-by would retell in a sentence, and that your photo, type and flat shapes can carry well. Keep the second best in hand for step 6.

For a sale, a shop's offer or an opening, that news is the idea: choose the device that makes it physical, and let a proof point, such as how long the broth cooks, be the line under it.

## 3. The headline

Write twelve for the chosen idea, in the reader's own language as a native copywriter would write it, never translated: some that turn the tension around, some that say one concrete true detail, some that speak as the reader would, some that are almost too plain. Choose with three tests:

- Cover the picture: the line should then be incomplete, or strange. Cover the line: the picture should then raise a question. If the line only names what is seen or repeats a figure from the list, write again.
- Read it aloud. It sounds like a person, in eight words or fewer, five on a poster.
- It is true, and only this product can say it.

These are dead: "Meet X", "Introducing", "Elevate", "Experience", "Redefined", "More than just", "Where X meets Y", three words with full stops, "Your X, your way", a pun that sells nothing, the name of the sale, the product's name alone.

Under it, one plain line says what the product is and does, large enough to read with the headline, because a clever headline earns the question and this line answers it.

## 4. One picture, not sections

- **One scene reaches all four edges.** No photo panel beside a text panel, no coloured band with the details, no centred stack over a photo. Words live in the scene: in its empty ground, along its lines, behind or across the hero.
- **The hero takes half the page or more** and is cropped by an edge, turned, or far bigger than expected, unless a tiny hero in a great empty space is the idea.
- **Type and hero touch once, on purpose.** The best single move: the headline runs behind the product. Put the photo at the back, the words over it, then the same photo again on top at the same box with a mask in the product's outline (`Cut` below). A product with a plain outline, such as a bottle, a cup, a building or a chair, on a plain ground takes this well; hair, lace, leaves, glass and anything photographed against a busy place do not, so keep that photo whole. The letters and the part of the hero that crosses them must differ strongly in lightness: black on black clogs into one shape. Cover only the feet or the top of the letters, at most a third, and never a figure of the price. Where no overlap helps, let the words follow an edge of the hero exactly. Never paste the same cut-out twice: a copy is seen at once as a copy.
- **Three voices only**: the headline; the offer, the plain line, or an event's date and place; the small print. Everything else is cut or joins one of these. The small print is one block in one place, not four scraps in four corners, and reads at arm's length: on a phone nothing under 34 pixels, on a poster nothing under 48, all of it Medium weight or heavier. For an ad, use these in place of the 28 and 32 in `real-size`; A4 keeps its 16, and banners follow `every-size`. The headline is first or second in size; in a sale the price is one tight unit, figure, currency and old price locked together, and nothing else takes its colour.
- **The brand signs the ad** in a place you can find in two seconds: its given logo, or without one its name set as a wordmark with its own weight and spacing, two or three times the size of the small print, never as a line of body text. Next to it, the one next step.
- **Every word stands on calm ground.** Check each word, not each line: one that runs onto leaves, a hem or a window edge moves, shrinks or gets a `melt` under it. No hairline or thin italic face over a photo.
- Take the palette from the photo, one accent apart. Choose a display face with the brand's voice: a price-fighter, a couture house and a comedy night never share one. For Vietnamese, check that every stacked accent is whole and clear of the line above.

## 5. Working with a photo

- **The product is what the photo shows.** Never draw, add or remove a part of it: no hands on a blank dial, no label, no logo, no missing piece. When the photo argues with the words, change the words or the crop, and say in the reply which photo is needed.
- See it first. Put it on the page alone, screenshot it, and note its light, its empty ground, where the product stands in percent, and any flaw or other maker's name. Name such a mark in your reply and crop it out if you can.
- When the photo itself is dull, tinted or leaning, read `photo` and fix that before you take the palette from it. Leave a mood the photographer chose, and keep the product's own colour true. Send the same parts to every copy of the photo on the page, the one in `Cut` too, or the join shows.
- Cover a box: `insert({ parent, kind: "shape", shape: "rect", radius: 0, stroke: "none", box, fill: { image, fit: "fill" } })`. Use this for every photo that bleeds: on a coloured page a `picture` with neither `fit: "fill"` nor `crop` arrives in a white card. To choose the crop, make the box the photo's own ratio, larger than the page, and place it at a negative `x` or `y` inside a page-sized frame with `clip: true`.
- Need more ground than the photo has? Enlarge or shift the photo first. Only then extend it, and only from a plain ground: fill the page with the colour at the photo's edge and lay `melt` over the join. Never stretch, mirror or stack copies: the seam shows.

```
const melt = (parent, box, color, [x1, y1, x2, y2] = [0, 0, 0, 1]) => insert({ parent, kind: "picture", name: "Melt", fit: "fill", radius: 0, box, fill: { image: `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box.w} ${box.h}"><defs><linearGradient id="g" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}"/></linearGradient></defs><rect width="${box.w}" height="${box.h}" fill="url(#g)"/><path d="M0 0h2v2H0zM${box.w} ${box.h}h-2v-2h2z" fill="${color}" fill-opacity=".05"/></svg>` } });
```

- `melt` runs from clear to `color`, written `#rrggbb`: downward, upward with `[0, 1, 0, 0]`, rightward with `[0, 0, 1, 0]`, leftward with `[1, 0, 0, 0]`. Let its solid end run a few pixels past the join, and keep its two faint corner dots, since an SVG is trimmed to what shows and the fade would end in a line. Use it too as a soft shade under words on a busy photo.
- **Cut.** `const cut = insert({ parent: page, kind: "frame", name: "Cut", box: B, clip: true })`, then in it, in this order, a `path` in the product's outline with `mask: true` and `d` in 0 to 1 across `B`, then the photo with the very same box as below it, measured from the frame. Trace the outline from a screenshot, a hair inside the edge, with curves. Look at it at full width: a halo, a step or a bit of the old ground means trace again, or drop the overlap.
- With no photo, a product whose shape was described to you can be a `figure`, true to those words: name in the reply whatever else you chose, such as a colour. When nobody showed or described its shape, never draw it: choose an idea that type and a few flat shapes carry completely. Say in the reply that the product is a drawing, or which photo would lift the ad.

`screenshot` takes no `width` above the page's own. Use typographic quotes and apostrophes.

A story keeps every word clear of its top 270 and bottom 380 pixels. When a size read back says `measured: false`, the font was still loading: throw, and send the call again.

## 6. The client looks

Take the full screenshot and the 320 pixel one, and answer in words before you change anything: What do I see first, second, third? What would I tell a friend this ad says? Whose is it? Could it be a slide, a template or a rival's? What would an awards juror mock? Then fix the worst answer by changing the idea, the crop or the scale, not by adding things. If the honest score out of ten is under eight, go back to step 2 with another idea and build that; one full rebuild is normal. Then take something away. Look once more at 1:1 where the eye lands: a drawn thing must be whole, never sliced by a word or a panel, and two letters never touch by accident. Last, check each fact against the list, fix every other `problem`, and read `findings()`. The one crossing of type and hero that you made on purpose stays, reported as `overlap`; every other finding goes.

When the person wants the ad in more sizes, finish this one first, then read `every-size`.
