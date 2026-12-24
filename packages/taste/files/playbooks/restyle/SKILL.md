---
name: restyle
{{deck}}
description: "Read when the person asks to change a deck's brand, colours, fonts or style."
{{page}}
description: "Read when the person asks to change a page's brand, colours, fonts or style."
{{end}}
---

# Restyle

**You own the look, never the words or figures.**

1. Run `choose-style`, or take the brand the person names: `colors: { accent1: "brand:<domain>" }` takes a client's colour from its logo.
{{deck}}
2. Apply it with `variables({ colors, fonts })` in `execute`, so every slide follows. Set a raw value on a layer only where the person asks for that layer.
{{page}}
2. Apply it with `variables({ colors, fonts })` in `execute`, so every layer that takes a theme colour or font follows. Then look for layers that hold a raw colour or font of the old look, art and pictures included, and move them to the new one. When light and dark swap places, give each part of the art its new role by hand, or strings, outlines and shadows vanish into their neighbour.
{{end}}
{{deck}}
3. Run `check-slide` on every slide, and fix what the new look breaks: `contrast`, `readable-size` and `fits-its-box` above all.
{{page}}
3. Run `check-slide` on every page, and fix what the new look breaks: `contrast`, `real-size` and `fits-its-box` above all. A new font changes every line's width, so fit the message again.
{{end}}
{{deck}}
4. Leave every word, figure and the slide order as they were (`keep-the-persons-work`).
{{page}}
4. Leave every word, figure and the composition as they were (`keep-the-persons-work`). When the request makes a fact on the page look out of date, such as a summer date on a winter reprint, leave it and say so in your reply.
{{end}}
5. Run `final-check`.

{{deck}}
**Reply:** the colours and fonts, what changed across the deck, and each slide you had to fix.
{{page}}
**Reply:** the colours and fonts, what changed on the page, and anything you had to fix.
{{end}}
