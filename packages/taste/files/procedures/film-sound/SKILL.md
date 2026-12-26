---
name: film-sound
description: "Run when choosing a film's tempo, music and hits."
---

# Sound

You can't hear the film. You can place its sounds so that they are right.

- `variables({ tempo, key, music })`. `juice` is bright and bouncing, `midnight` is slow and deep, `parade` is proud and marching. Tempo 84 to 96 for something precious, 108 to 118 for most, 124 to 132 for sport and play.
- `sound` on a shot plays on its first beat, where the picture cuts: `hit`, `slice`, `glass`, `flutter`, `rise`, `drop`, `breath`. A shot without `sound` cuts in silence. The music plays by itself.
- **Three to five sounds in a film, not one on each cut.** `hit` on the first shot, `rise` on the breath, `drop` on the great moment, `hit` where the name lands. A sound that is everywhere is nowhere.
- `breath` or `rise` takes the music down, so the moment after it is louder without being louder.
- What moves on screen moves on a beat: `every: 1` for a crowd that hops, `.5` for a rush. `drop` lands on beat 1 of its shot, so a name that should land with a thump wants the thing to drop there.
- Give the last shot 6 beats, so the music can end.
