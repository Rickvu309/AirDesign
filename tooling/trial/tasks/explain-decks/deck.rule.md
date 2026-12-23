# An explaining deck passes only when a picture of every slide came back

`deck.ts` reads only the slide list, keeps one `slide-NN.jpg` per slide for the facts check, and keeps their contact sheet as `slide.jpg` for `trial judge`. It keeps what came back even when a picture is missing. `tooling/trial/tasks/explain-decks/deck.test.ts` holds it.
