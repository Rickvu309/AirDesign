---
name: film-formats
description: "Run when a film of layers is needed upright, square or wide as well: laying each shot out again, so nobody can tell which format came first."
---

# One film in three formats

The story, the words, the moves, the beats and the sound are the same film. **Where things stand, how large they are, how lines break and where the camera looks is drawn again for each format.** An upright film that shows the wide one smaller, or its middle cut out, is not finished.

**The place names the format, so don't ask.** TikTok, Reels, Shorts, Stories, or "Instagram" alone: 9:16. A post in a feed or an ad in one: 1:1. A website, YouTube, X, LinkedIn, Product Hunt, or no place at all: 16:9. Before the first shot, `variables({ size: { w: 1080, h: 1920 } })` makes the film itself upright, and 1080 by 1080 square. A film with shots keeps its size: finish it, then lay out the format they need. The one they post gets the care.

End your answer with where it is: on a computer, the three small frames beside Export show each format, and Export makes the one on the screen. Never tell anybody to crop.

```js
format({ to: "9:16" })
update({ target: title, size: 150, text: "The answer\nwas in\nthe chat", box: { x: 80, y: 360, w: 920, h: 520 } })
update({ target: sidebar, hidden: true })
update({ target: chat, scale: 1.8 })
update({ target: chat, box: { x: 60, y: 980 } })
animate({ target: { layer: chat, move: 1 }, from: { y: 600 } })
camera({
  shot,
  moves: [
    { at: 0, x: 540, y: 960, w: 1080 },
    { at: 4, see: chat, fill: 0.94, feel: "guided" },
  ],
})
screenshot({ target: shot })
```

## How it works

- `format({ to: "9:16" })` stands first in the call. All of that call then works in this format, with sizes in its own pixels: 1080 by 1920, or 1080 by 1080. The other formats don't change. A call without `format` changes the film itself.
- A format starts as the first film made smaller, in the middle. That is where you begin, not a result. Every number is already in this format: places, sizes, the way a move goes, the camera. `get` gives them as they stand here.
- **Here you can change** `box`, `size`, `scale`, `hidden`, `radius`, `align`, `lineHeight`, `layout`, line breaks with `"\n"`, the camera, and where a move goes: `animate({ target: { layer, move: 1 }, to: { x: 80 } })` changes `x` and leaves the rest of that move. A move with steps takes `steps: [{ x: 0 }, { x: 80 }]`, as many as it has. `get({ target: layer }).moves[layer].moves` gives them, with their ids. `on`, `as`, `see` and joins follow the layers to their new places by themselves.
- **The same everywhere:** words, colors, pictures, layers and their order, which moves there are and when, joins, sounds. Change those in a call without `format`, and every format has them.
- `update({ target, scale: 1.6 })` makes a layer larger with everything in it, from its top left corner, counted from the size it has now, so a script that runs twice makes it larger twice: a wave of a hundred bars is one `group`, made in a call without `format`, and one `scale`. `box` with `x` and `y` moves it. **Leave the width and height of a group alone, or all that is in it is stretched:** a group has no edge of its own, so place what is in it. A frame keeps what is in it as it is.
- How wide is a word? `update({ target: word, size: 120, resize: "widthAndHeight" })`, then `get({ target: word }).box` measures it. So words of several layers can stand in one line.
- A photo or a plain ground that has to fill another shape needs `fit: "fill"`. Set that in a call without `format`.
- Something only one format needs, such as words that were part of a picture and have to break: insert it with its moves in a call without `format`, and hide it in the others.
- Something has to fade in one format only: give it a move that changes nothing in the film, `to: { opacity: 1 }`, and in the format `to: { opacity: 0 }`. A layer that already fades, comes or counts in the film needs no new move: change that one in the format, or the new one shows it too early in the film. After every change of the source, look at the source once more.

## Lay it out again

Look at a shot and say its job in one line: "the reader finds the answer". Then draw that job for a tall picture, as if no wide one existed.

1. **One thing at a time, as wide as the picture.** What stood side by side now stands one above the other, in the order it is needed. The thing that matters takes 85 to 95% of the width.
2. **Words get larger, and their lines are new.** Break where a speaker would breathe. Big type is 130 to 260 px high in an upright film, in two to five lines. A name of two words can stand on two lines. Nothing is read below 26 px, and app text wants 36 px or more.
3. **An app screen is not shrunk.** Hide its sidebar, its toolbars and its empty parts. Show the part that matters close, and let the camera travel over the rest: down the list, from the message to the answer. Rows and cards that were wide get narrower and taller. If the app has a phone view, that is the picture to build from. Never invent a bar or a button that the app doesn't have. What a person does changes with it: nobody drags with an arrow on a phone, so hide the arrow and show what they do there, such as a tap or a request in the chat. A hidden layer makes no sound, and what waits for it keeps its beat.
   **Whoever types is close.** The box they type in stands alone and as wide as the picture, and the camera goes back when they press.
4. **Fill the height.** An upright picture is tall, so rows, bars and gaps get the height. If a shot uses only a band in the middle, put its parts one above the other, make them larger, or let one stand against the top or the bottom edge. A card can run off the bottom of the picture, as a real app does. An empty strip of ground under a card says that the film was wide.
5. **Near and far stay as far apart as they were.** Where the wide film opens on three words and pulls back to the whole app, this one does too: a few words over the whole picture first, 200 px and more, then far. What the wide film hides at first, a name, a clock or a button, stays out of this picture too until the camera pulls back. A screen that fits the width from the first beat to the last has no great moment left. Read the smallest and the largest `w` of the source's camera: the ratio between them is the size of its great moment. Keep most of it: where the source comes 3 times closer, come at least 2.4 times closer here.
6. **Moves follow the picture.** What came in from the side may come from below. A row that ran to the left runs up. Something that crossed the whole picture still has to cross it: read the far ends of its moves, and set them for this width and height.
7. **What carries over still meets.** A layer that becomes another one in the next shot lands where that one now stands, so check both ends of each join.

A square is not a small wide film either. It has room for one thing and its line of words above or below it. Take the upright layout as the start more often than the wide one.

## The edges

TikTok, Reels and Shorts draw over an upright film. Keep words and the thing that matters **below 220 px, above 1536 px, and left of 920 px from 1150 px down**. Use all of that height. Pictures, grounds, bars, cards and the rest of an app screen go on below it, to the edge of the picture: a shot that ends at 1400 px with empty ground under it looks unfinished. In a square and a wide film, 60 px on every side is enough.

## Look

- `screenshot()` in a call with `format` shows that format. `screenshot({ formats: true })` shows all of them after one another, and `problems` says what is cut off, too small to read, under the buttons, or not laid out at all, with the format in front.
- Look at each shot at rest, and in the middle of its largest move, with `screenshot({ target: shot, beats: [2, 2.5, 3] })`: a stretched or lost layer often shows only on its way. Then compare the formats shot by shot: the same thing happens at the same beat.
- **Would someone who only sees this one guess that it came from another format?** Bars above and below, a small screen in a large empty ground, words cut off by an edge or a title in one long thin line give it away. Repair those before you show it.
- After a change of the film, the answer names what each format has set for itself. New words can be longer than the old ones: look at every format again.

Say which formats the film has when you hand it over, and what you showed differently in each.
