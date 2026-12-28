---
name: new-film
description: "Read when the person asks for a film, a launch video, a teaser or anything that moves, new or reworked."
---

# New film

**For an app, a web app or a tool, the guides `film-quick` and `film-moves` are all you need.** The first says what to make and what to say to the person, the second what a script on a film can do. Make it in five or six calls: the pictures, one step a call, a look, one repair. Nobody watches a video for what you read before it.

What is different for you, who work from outside the app:

- **The film** is the one that is open. `airdesign_get_app_state` gives its id. It holds one empty shot, and your first shot takes its place.
- **The person's pictures** are files. Open them and read what they show. Then `uploadLink()` gives a link: post each file there, and it answers a hash for `insert({ kind: "photo", name, image: hash, cutOut: false })`. A web address works as `image` too. That is a call of its own, before the opening. Where `film-quick` speaks of a note beside the message, `get()` tells you the same.
- **A film has no `fonts` of its own.** Each text takes its `font`. Leave out the guide `execute`: it is for decks and pages.
- You may see the answer to each call before you write the next. Look once at the whole film, not after each shot.

**For a thing that was photographed**, such as a cup or a shoe, leave `film-quick` out. Read `film`, `film-camera`, `film-light` and `film-sound`, and work through `film`, one section a step. Read `film-ideas` once you have chosen your idea, and `film-scenes` before you use a ready-made one.

Read another guide only when its case comes up:

- a link and no pictures: `film-link`. A screen recording: `film-recordings`.
- a finished film upright, square or wide as well: `film-formats`.
- a ground that drifts or answers a press: `film-grounds`.
- the film is done, nobody is waiting, and you want it to be the best they have seen: `film-apps`, a second round. It says when `film-examples` and `film-scripts` help.
