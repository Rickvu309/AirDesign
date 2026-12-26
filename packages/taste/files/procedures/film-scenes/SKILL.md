---
name: film-scenes
description: "Run before using a shot with `set`: the beats, settings and weak spots of each ready-made film scene."
---

# Scenes that are directed already

`set: { name, props }` beside `photo` plays one, with its own camera, light and movement. Leave out `camera`, `clone` and `move`. One scene a film, at most, and the shots around it are quiet. Look at it with `screenshot` at three beats: the start, the great moment and the end.

Choose by what the product is, not by which is loudest. A name worth shouting wants `poster`. A small thing that looks good in numbers wants `tray`. A photo with a good background wants `leap`.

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
