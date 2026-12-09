# An exhibit run passes only when the person has one deck of one slide and its screenshot came back

The check reads only `get().slides`, because a full deck read cuts off at 20,000 characters, then screenshots the first slide into `slide.jpg` beside the run, which `trial judge` reads. It keeps the picture even when the deck has more than one slide. `tooling/trial/tasks/exhibit/picture.test.ts` holds it.
