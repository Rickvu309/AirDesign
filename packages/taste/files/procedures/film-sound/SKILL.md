---
name: film-sound
description: "Run when choosing a film's tempo, music, hits and small sounds."
---

# Sound

You can't hear the film. You can place its sounds so that they are right.

## A film of layers has its sound already

What moves makes its own quiet sound, on the beat you see it, on its side of the picture. You write nothing for it.

- A press clicks. Typing has a key for each letter. A number ticks and rings on its last digit. A dragged card is set down. A layer that travels lands with a note at each place it stops: the higher in the picture, the higher the note, so rows moved `by: "child"` play a tune. What opens or grows quickly pops, a large one passes with air. What leaves, a scroll, a fast camera and a join pass with air.
- Fades, small nudges, slow drifts, closings, small words that come in pieces and the pointer on its way are silent.
- The name rings: the largest words of the last shot, when they have arrived, if no press, typing or count follows and it is no more than 10 beats from the end.
- `music: "calm"` is the bed under it, unless you choose another. It swells while things happen, falls while the picture rests, holds its breath before a press that stands apart and opens on the name. So **pictures that rest make the sound good**: nothing before the great moment is what makes it great.

`screenshot()` answers `film.sounds`: every sound of each shot with its beat, layer and move. Read it once at the end, and ask of each: would you hear this in the room? Then change only what is wrong:

- `animate({ target: { layer, move }, sound: "none" })` silences a move. Things that arrive together are heard as one or two, the largest: to hear one more, give its move `sound: "land"`. A list of 20 landings is a rattle: keep the first and the last, or the ones that matter.
- `sound` with a name gives a move another one: `click`, `keys`, `tick`, `ding`, `land`, `pop`, `swish`, `name`, or `glass`, `hit`, `slice`, `drop`, `rise`, `breath`, `flutter`. `null` brings its own back. A move with several stops then sounds once, at its largest.
- `sound` on the shot plays on its first beat, in place of the air of its join. `"none"` leaves its join, its camera and a name that stands from the start silent.
- `variables({ level: { music, moves } })`, each 0 to 1 and 0.8 when left out, weighs the bed against the rest. `music: "none"` leaves only what things do.
- If the name rings on the wrong words, or not at all, give the right move `sound: "name"`: then nothing else rings by itself.

## Music and hits

- `variables({ tempo, key, music })`. `juice` is bright and bouncing, `midnight` is slow and deep, `parade` is proud and marching, `calm` is a soft bed for app films. Tempo 84 to 96 for something precious, 108 to 118 for most, 124 to 132 for sport and play.
- In a film of photos, `sound` on a shot plays on its first beat, where the picture cuts: `hit`, `slice`, `glass`, `flutter`, `rise`, `drop`, `breath`. A shot without `sound` cuts in silence. The music plays by itself.
- **Three to five sounds in a film, not one on each cut.** `hit` on the first shot, `rise` on the breath, `drop` on the great moment, `hit` where the name lands. A sound that is everywhere is nowhere.
- In a film of photos `breath` or `rise` takes the music down, so the moment after it is louder without being louder.
- What moves on screen moves on a beat: `every: 1` for a crowd that hops, `.5` for a rush. `drop` lands on beat 1 of its shot, so a name that should land with a thump wants the thing to drop there.
- Give the last shot 6 beats, so the music can end.
