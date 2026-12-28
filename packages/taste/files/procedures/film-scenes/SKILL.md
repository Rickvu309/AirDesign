---
name: film-scenes
description: "Run before using a shot with `set`: the beats, settings and weak spots of each ready-made film scene."
---

# Scenes that are directed already

`set: { name, props }` beside `photo` plays one, with its own camera, light and movement. Leave out `camera`, `clone` and `move`. One scene a film, at most, and the shots around it are quiet. Look at it with `screenshot` at three beats: the start, the great moment and the end.

Choose by what the product is, not by which is loudest. A name worth shouting wants `poster`. A small thing that looks good in numbers wants `tray`. Something soft or quiet wants `thread`. Anything you pour, drink or put on your skin wants `bubbles`. A photo with a good background wants `leap`. News, or a thing that belongs somewhere, wants `place`. An app or a tool wants `screen`.

## `leap`

The person's own photo lies there as a print, the product jumps out of it on beat 4 and lands on beat 5. Give it 6 beats for the leap alone, or 12 and it multiplies into a crowd.

**Fails** when the photo has no background left: there is nothing to leap out of.

## `avalanche`

One product, then thousands of it break loose and rush past you. 8 beats or more.

**Fails** after a crowd: it starts again from one, so cut to it from a close or quiet shot.

## `round`

4 to 8 photos with one round thing in each, one actor for each photo. The circle stays in its place, turning, while everything around it changes on the beat. Give it about a beat for each photo.

## `tray`

14 to 32 of the product stand in a ring on a round tray. It spins with the music, stops, and all of them hop on the beat, a large one in the middle. 10 to 14 beats, one actor, no words.

```js
const can = get().photos[0].id
insert({ kind: "shot", beats: 12, photo: can, set: { name: "tray", props: { many: 23, dance: 1 } } })
```

`dance` goes from 0 to 1. A photo with no cut-out is wrapped round a can, so use one only when it is a flat label for a drink.

## `poster`

A word of up to 14 letters, spaces counted, stands there in giant solid letters, and the product is one of them: a bottle an I, a ring an O, anything else in front. Real material rushes in, time stops while the camera glides to the label, then all of it falls and one last thing lands.

```js
const serum = get().photos[0].id
insert({
  kind: "shot",
  beats: 16,
  photo: serum,
  ground: "#f28a92",
  freeze: 5,
  words: { text: "SKIN", ink: "#fff3ee" },
  set: { name: "poster", props: { colors: "#c3123a", name: "Rose serum" } },
})
```

- The other photos in `actors` are thrown, each one small thing cut out, such as a petal or a bean, with `thin: true` for petals and leaves. With no other photo, satin covers the product and is pulled off, and `throws: "strands"` throws laces.
- `colors`, one or more in one text (`"#c3123a gold"`), paints the satin or the laces.
- `name` and `line` are small words on the wall, only ones the person gave you.

**Fails** when a wide product stands before a short word and hides it, and when what is thrown has nothing to do with the product. Beans belong to coffee, not to a shoe.

## `thread`

You are inside a wall of thick twisted thread. The threads part one by one on the beat, light comes through, the product pushes out between them, and they hold it. For anything knitted, soft or worn, and for a quiet product that needs a strong place.

```js
const shoe = get().photos[0].id
insert({
  kind: "shot",
  beats: 19,
  photo: shoe,
  set: {
    name: "thread",
    props: { colors: "#c42a1e #ae201b #8c1613", through: 10.5, laceFrom: "0.47 0.17", laceTo: "0.48 0.14", pull: 16 },
  },
})
```

- 19 beats, 12 at least. `through` is the beat the product comes out, so put it on the music's great moment. The first four threads leave on the four beats from six before it, and the rest faster and faster. In a shot under 19 beats they leave closer together.
- `freeze` does nothing here.
- `colors` is three or four close shades of one colour. One flat colour looks like plastic, and many colours look like a craft shop.
- `laceFrom` and `laceTo` are for shoes only: a lace is pulled tight on beat `pull`. Both are places in the cut-out photo, across and down from 0 to 1. It has to start on a lace.
- `turn` and `lean`, in degrees, stand the product another way when it does not sit well.

**Fails** when the thread has the product's own colour: a red bottle is lost in red. Set it against the product, light thread for a dark thing and dark thread for a pale one. It fails with words too, because letters lie flat over the depth, so give the name its own shot. And it needs a product seen from the front or the side, never from above.

## `bubbles`

You are inside a clear liquid. A large drop floats towards you with the whole product in it, upside down, as in a real drop. It fills the picture and bursts, and the product stands there among rising bubbles, with small ones sitting on it. The camera goes close to the label, then back, and one last bubble climbs along the side and is gone.

```js
const serum = get().photos[0].id
insert({
  kind: "shot",
  beats: 17.5,
  photo: serum,
  set: { name: "bubbles", props: { colors: "#6d0728 #e8587a #ffd2cd", burst: 8, last: 15 } },
})
```

- 17.5 beats, 10 at least. `burst` is the beat the drop bursts, so put it on the music's great moment, with 7 beats or more after it for the look at the label and the last bubble. `last` is the beat the last bubble goes.
- `colors` is the liquid: dark, middle, pale, in this order, all shades of one colour. With one colour the scene makes the other two. Take it from what is in the bottle.
- `turn` and `lean`, in degrees, stand the product another way. `freeze` does nothing here.

**Fails** when the liquid has the colour of the label, and with things that must stay dry: a book, a phone, a shoe with a suede top. It needs a product seen from the front, cut out of its photo. Give the name its own shot, before or after.

## `place`

One photo of a real place, one product, one event. AirDesign reads the ground, the sun, the light and a free spot from the photo, and films the product there. 8 to 16 beats, no words, no crowd.

```js
const flask = get().photos[0].id
const bridge = insert({ kind: "photo", name: "Bridge", image: "https://…", cutOut: false })
insert({
  kind: "shot",
  beats: 12,
  photo: flask,
  set: { name: "place", props: { in: bridge, height: 0.2, size: "monument", camera: "found" } },
})
```

- `in` is the photo of the place. `height` is how tall the product is in real life, in metres. Look it up or judge it with care: at real size a wrong height looks wrong.
- `size: "true"` is its real size. It says the thing belongs here: a chair at a station, cups on a tree stump. `size: "monument"` is as tall as a house. It says this is news.
- `camera`: `still`; `closer`; `found`, which starts on the empty side of the place and comes round to the product; `rise`, which starts at its foot and looks up.
- **Choose the event from what this thing would do to this place.** Name three, then take the best one. Falling is only one of them, and the second film where something falls is a copy.
  - It was there all along: `camera: "found"` and nothing else. For a thing that belongs here.
  - It lands: `lands: 8` is the beat it touches the ground. Its shadow comes first and waits. For something heavy and unexpected.
  - It turns to us: `turns: "4 6 -35"` starts on beat 4, takes 6 beats and comes from 35 degrees away. For a thing with a face or a name. 35 degrees is the most a round thing can take, 30 a flat one.
  - It opens: this set can't do that. Cut to a shot that opens it.
- `light` says where the sun is. Leave it out first. When the answer says the sun could not be read, look at the photo with `screenshot({ target: bridge })` and say it as seen from the camera: `light: "behind-left low"`. Shadows point away from the sun. `light: "soft"` is for a gray day or a room where nothing throws a clear shadow. A wrong shadow is worse than none.
- `hand: 1` films it like a passer-by with a phone, `hand: 0` like a crane.
- The other numbers you see in `props` were read from the photo. Leave them. The place is read again when you change `in`, `size`, `height`, `camera`, `light` or the product. If the film's shape changes, set `camera` again.

**Choose the photo for its floor, not for its beauty:** wide, empty, level ground in front, taken from eye height, all of it sharp. Take one with **nobody near**, or with people small and far. They stand still for the whole shot, and one frozen face makes it a photo again. **Look at the photo before you use it**, with `screenshot({ target: bridge })`. Is there a shop name, a poster, a number plate or a flag you can read? It would play a part in someone else's film. Take another photo, or a spot where it's out of the picture.

**Fails** when the photo has only water, a close table, or no free ground. The answer says which, and what would work: the other size, or another kind of photo. A photo holds a few steps of camera, so don't ask it for a walk.

## `screen`

Two real screenshots, one just before a press and one after it, as two actors in that order. The button sinks, a wave runs out of it, the pieces of the next screen rise as solids and do what the product does, and the last frame is the real screenshot, flat and sharp. 14 to 20 beats, no words. `film-quick` has the way to make an app film from flat, sharp layers: take this set only when the idea needs depth.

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

**Fails** when the screenshots are crops, photos of a screen, or a page that is one large picture: there are no pieces to lift.
