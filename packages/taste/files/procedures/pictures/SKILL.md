---
name: pictures
description: "Run before searching for a picture or design material with photos(): stock photos, real places and things, museum art, maps, colour icons, 3D objects, illustrations, shapes, arrows, frames, patterns, textures and NASA pictures. Says where to look, what to type and how to credit."
---

# Find a picture

`photos({ query, from?, page?, style?, colors?, orientation?, count? })` finds free pictures a person may publish, for business too, and shows them to you on one numbered sheet. Pictures from a `page` are the exception: see below. Search in one call, look at the sheet, then place your choice in the next. `from` names where to look:

- Left out: stock and real-world photos together. Start here for a photo.
- `"stock"`: people, food, rooms and work, posed and well lit.
- `"world"`: real, named places, buildings, animals, machines and events, such as `photos({ query: "Long Biên Bridge", from: "world" })`. Use it whenever the slide names something that exists, and for a famous painting: name the work and its painter.
- `"art"`: paintings, prints, patterns and objects from museums, by subject. A detail of one, cropped large, makes a cover or a background no stock photo can.
- `"drawing"`: maps, flags, diagrams and signs, such as `photos({ query: "vietnam map", from: "drawing" })`. Check that a map shows the borders and names the person would expect.
- `"icon"`: colour icons, each subject drawn in the same styles: clay, 3d, glass, gradient, pastel, plush, bauhaus, comic, chrome, emoji, duotone and solid. Ask once without `style` to see a subject in each, pick the style that suits the deck, then name it in every later search, such as `photos({ query: "shield", from: "icon", style: "clay" })`. Use them large, as a card's or a slide's picture. For small line icons beside text use `icons`. Duotone and solid come in black: colour them with `recolor`.
- `"3d"`: about 2,000 rendered objects on a clear ground, such as `photos({ query: "rocket", from: "3d" })`. Some come in colour, clay, gradient and gold: name one in the words, such as "gold trophy", and keep to it. They are small files: keep each within 400 pixels.
- `"illustration"`: people at work, scenes, ink figures and vintage plants. Give `colors: ["#0f9d58"]` to draw the coloured ones in the deck's accent.
- `"shape"`: sunbursts, stars, blobs and badges, hand-drawn arrows, circles and underlines, vintage frames, dividers and ornaments. `recolor` gives them any colour. A drawn arrow or circle round the one thing that matters does more than a decoration.
- `"pattern"`: seamless geometric, floral, Japanese, art deco, Memphis and sunburst patterns, drawn in the colours you give: `photos({ query: "waves", from: "pattern", colors: ["#0b1f3a", "#ff7a59"] })`, the ground first. Each is one large sheet: place it with `fit: "fill"` on a cover, a band or a slide, or `crop` a corner of it for a card. Never put small words on it.
- `"texture"`: seamless paper, wood, stone, concrete, brick, metal and cloth, for a ground with `fit: "fill"`. The preview shows it on a ball; it is flat when placed.
- `"space"`: NASA's pictures of space, Earth and flight. It leaves out what other agencies and companies own, so Hubble and Webb pictures are not in it. Some carry a white strip with a number at the bottom: `crop` it off.

## From a web page

`photos({ page: "https://example.com/menu" })` shows the pictures on one web page, such as the site of the person's own shop, hotel or product; add `query` to put the ones that match first. Nobody has checked their rights. Place one only when the site is the person's own, or they say they may use it. Otherwise look, then search for one like it.

The same call brings `site`: the page's name, its headline, lines and button words as written, the typeface and colours of each, and `logo`. Use it to make something that looks like it came from the person's own site: their words exactly, `site.fonts[].font` when AirDesign has that typeface, and `site.colors`. Look at the pictures before you trust the colours: a site with a light and a dark look gives only one.

## What to type

Search with two or three plain English words for what the camera would see, not the idea: "hands passing a parcel", not "trust". When nothing on the sheet fits, change the words or the source; a wrong photo is worse than none. Pick photos that share light and colour when they sit in one deck, and leave calm ground where words will go.

## Place it and credit it

Each picture has a `number`, its place on the sheet, and `image`, `width`, `height`, `alt`, `credit`, `licence` and `page`. Set `image` as a picture fill or a picture block's tile.
{{deck}}
Print every picture's `credit` on that slide's source line at `layout.region.source.y`, unless its `licence` says it needs none.
{{page}}
Print every picture's `credit` small at its edge or in the page's small print, unless its `licence` says it needs none. In an ad, never show a person anyone could recognise from a photo credited to Wikimedia Commons, NASA or ISO Republic, and never use a picture whose `licence` says it is not for an ad.
{{end}}
A source that is busy answers no `photos` and a `note` saying what to do, and the rest of the script goes on. If no search answers, ask the person for their photos and use `uploadLink()`.

To straighten, light, cut out or clean up a photo once it is placed, read `photo`.
