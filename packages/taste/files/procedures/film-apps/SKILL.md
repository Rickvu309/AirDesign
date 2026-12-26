---
name: film-apps
description: "Run when the film is for an app, a web app or a tool: which screens to ask for, the one action, and the shot made from them."
---

# A film for an app

The interface is the material. Film the real screens. Never draw a screen the person doesn't have, and never show a number, a customer or a feature that isn't there. When you miss a screen, ask for it.

A shot can also be built from layers, flat and sharp, where buttons press, words are typed and cards open: `film-moves` has the words for it, and `split` turns a real screenshot into those layers.

## 1. The one action

What does a person do here, and what do they get? Ask and get a chart. Scan and get paid. Type a command and see it pass. The film is that action, made huge, from start to finish. If it needs a third screen it is a tour: choose a smaller one.

**Ask for two screenshots of the same size**: one just before the press, one with the result. Whole screens, sharp, at the shape of the film where that is possible: beside a narrower one the film shows its background colour. Look at both and say what a stranger must not read: names, addresses, balances, keys. Ask for a screen with sample data instead of hiding it.

## 2. The shot

The screenshots the person gave are in the film as photos. `before` and `after` are their ids, from `get().photos`.

```js
insert({
  kind: "shot",
  name: "Send",
  beats: 16,
  ground: "#f4f2ee",
  light: { az: -56, el: 27, hard: 0.85, sweep: 34 },
  actors: [{ photo: before }, { photo: after }],
  set: {
    name: "screen",
    props: { verb: "stand", press: "0.72 0.81 0.05 0.08", words: "0.24 0.7 0.4 0.06", hero: "0.2 0.18 0.5 0.55" },
  },
})
```

`verb` is what the press causes. Take it from what the product does for people, in their words, and say why before you choose:

| The product                                           | `verb`  | What happens                                                             |
| ----------------------------------------------------- | ------- | ------------------------------------------------------------------------ |
| Makes something from a sentence: charts, pages, plans | `stand` | Bars rise as towers, cards and rows as pages of a pop-up book            |
| Splits, cuts, cancels: bills, tickets, contracts      | `tear`  | The screen tears apart along its lines, and the pieces find their places |
| Tidies, connects, checks: code, links, schedules      | `pull`  | Everything hangs loose until one cord pulls it straight                  |
| Ranks, plans, chooses: lists, boards, prices          | `sort`  | Rows and cards trade places until each is home                           |
| Collects, imports, fills: inboxes, records, carts     | `pour`  | Everything falls in and settles where it belongs                         |

If two fit, take the one a stranger would name when they see the result. A second film for the same person gets another verb only when the product does another thing.

Each place is `"x y width height"` in shares of its own screenshot, from 0 to 1, close around the thing.

- `press`, on the first: the button. Without it the shot guesses, and it guesses wrong on a screen with many buttons.
- `words`, on the first: the line a person types there, such as a prompt or a search. The picture opens close on it while it is written. **Leave it out when nothing is typed**: then the picture opens on the whole screen, flat and sharp, and dives to the button.
- `hero`, on the second: what they came for. The verb acts on this. The biggest group of like shapes is the best one: bars, cards, rows, or the lines of a list. Photos in it stay whole and stand up like cards. Cards on a page with a colour gradient or a photo behind them stay flat, so name a group on a plain page. So do cards that have only a wide soft shadow and no line or colour of their own. Rows parted only by thin lines don't stand up: give them `sort`, `tear` or `pull`.

The light above is a low sun: long shadows make small pieces read. Keep it low, and turn it to the other side when the button sits on the left.

It keeps its own camera, so leave out `camera`, `move` and `clone`. One screenshot alone works too: then the same screen stands up and lies down again.

## 3. Around it

- **The first second is a screen that reads.** From the frame at 1.0 s, with the sound off, a stranger can say what this app is for.
- **One cause for everything.** The press sinks the button, the button wakes the screen. Put a finger on each motion and say what caused it. Cut the ones with no answer.
- **The last frame is the real screen.** Hold it. Nothing moves after it lands. Then the name, in a shot of its own, set the way the app sets things.
- The whole film is short: this shot, and the name, 20 to 28 beats together. Add a third shot only when it shows what the person does with the result. Where `film` asks for more shots or a later great moment, this guide wins.

The name stands in the app's own colour, and the finished screen drops in beside it. The `_` keeps its place, so it can't cover a letter:

```js
insert({
  kind: "shot",
  name: "Name",
  beats: 6,
  ground: "#1f7a4d",
  words: { text: "Rotafold_", line: "Fill the week", place: "behind", size: 0.94, ink: "#ffffff" },
  actors: [{ photo: after, at: 1, move: { how: "drop" } }],
  camera: { from: { az: -4, el: 5, far: 4.4, y: 0.38 }, to: { az: 2, far: 4 } },
})
```

**It goes wrong when** a laptop or a phone floats at an angle on a gradient, glass cards hang in the air, captions list features one after another, everything moves all the time, or the film claims a waiting time nobody measured.
