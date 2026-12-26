---
name: film-grounds
description: "Run when the ground behind a shot of layers should drift, answer a press or turn to another color."
---

# A ground that moves

`ground` takes a color, or a ground that lives by itself behind the layers:

```
update({ target: shot, ground: {
  look: "dots",
  colors: ["#f7f6f2", "#d6d3ca", "#1a5cff"],
  turns: [{ after: press, layer: button, colors: ["#1a5cff", "#4d7dff"] }],
} })
```

- `flow` is slow, soft color. The first color fills most of it and the last lies at `side`, so words go on the other side. `dots` is a fine grid that rests until a press sends a ring through it: the first color is the ground, the second the dots, the third the ring. `plain` is one color that can turn.
- `turns` change the colors, with `at` or `after`, `plus`, `for` and `feel` as in a move. `layer` lets the new color grow out of that layer, `side` sweeps it in, neither turns it everywhere at once.
- **The words don't change color by themselves.** After a turn from light to dark, give them `ink` in a move with the same start.
- `ground` is written anew each time, so send all of it. A ring is no answer to a press: something on the screen still has to happen.
- Most shots of an app film want one plain ground. Use one look for the whole film, and a turn once, where the story turns.
