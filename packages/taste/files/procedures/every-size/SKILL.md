---
name: every-size
description: "Run when one finished ad is wanted in more sizes: which sizes, a copy for each, what to drop, and where each place covers the picture."
---

# Every size

Make one file for each size, and compose each for its own shape. A resized ad is not an adapted one.

## Which sizes

Make the sizes the person names. When they say "every size" and name none, make these, less the one the ad already has:

| Size                                      | Where it runs                                  | Keep words clear of, in pixels          |
| ----------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| 1080x1920                                 | Meta Stories and Reels, YouTube Shorts, TikTok | top 288, right 195, bottom 672, left 65 |
| 1440x1800                                 | Facebook and Instagram feed, X, LinkedIn       | 5% of the shorter side                  |
| 1200x1200                                 | Google, LinkedIn, Facebook carousel            | 120 on every side                       |
| 1200x628                                  | Google, LinkedIn, TikTok                       | top and bottom 63, left and right 120   |
| 300x250, 300x600, 160x600, 728x90, 320x50 | Google banners                                 | 5% of the shorter side                  |
| 1024x533                                  | Zalo                                           | 5% of the shorter side                  |

`findings()` checks less than this table: on 1080x1920 only the top 270 and the bottom 380, never the sides, and on the other sizes none of it. Compare each word's `box` with the table yourself. TikTok publishes no numbers, so ask the person to look at its preview.

## The order of work

1. Finish the first ad, since every fault in it is copied. List its facts.
2. Take one shape at a time, its largest size first: tall (1080x1920, 300x600, 160x600), upright and square (1440x1800, 1200x1200, 300x250), wide (1200x628, 1024x533), strip (728x90, 320x50). Copy the first ad for the largest, then copy that file for the rest of its shape.
3. Make each copy in a script of its own, sent without `deck` and `runId`. Name it "<ad>, <place> <w>x<h>". Five new files a minute is the limit: when a copy is refused, wait the seconds the answer names.

```
createDeck({ from: "<deck id>", name: "Hush One, LinkedIn 1200x628" });
variables({ size: { w, h } });
get({ target: get().slides[0] }).nodes
```

4. Compose it again, as below, and look at the screenshot of every size. The checks do not see a word on a busy part of the photo.
5. Read `findings()` until it is clean, stop the run, and go on to the next size.

## Compose again, never scale

- `variables({ size })` only stretches the outer boxes. It leaves type and everything inside a frame as it was. Start from it, never hand it over.
- For each shape choose anew: the crop of the photo, where the words stand, the line breaks and every size of type. Keep the idea, the words, the palette and the typefaces.
- Named text styles do not shrink: at 300x250 a `title` is still 56 pixels. Give every text layer its own `size`. On a banner no word is under 10 pixels.
- Keep the headline first and the details under it, never above. A struck-out price loses its line when it is small, and two bare prices mislead: write "was $15" on every banner.
- Let the product be cropped before it gets too small to know. On a strip, show it whole beside the words.

## What goes first

As the page shrinks, drop the web address first, then the plain line about the product. Next, shorten the headline before you shrink it. On 300x250 and 728x90 the headline, the name and the price are enough. The product, the offer, the name, the price and a legal line the ad must carry stay at every size.

## What each place asks

- A Google banner with a partly white background needs a visible border in a contrasting colour. Google's 1200x628 and 1200x1200 and Zalo's 1024x533 allow none, so draw it in the banner's file only.
- Google advises against words laid over its 1200x628 and 1200x1200 images. Say so when those files are for Google.
- A Google banner weighs at most 150 KB. Keep 320x50 under 50, which other banner networks ask. `exportDeck({ format: "png" })` gives each file's `bytes`: name any that is over, and say that a JPG of the same size is lighter.

A copy keeps the layer ids of the file it came from, so a later change, such as a new price, is the same `update` sent to each file that still has the layer.

**Reply:** each file by name, what each one leaves out, and what the person must still check.
