# An edit and a catch-up end when nobody answers, and a slow link always gets them through

`answerLimit` in `answer-limit.ts` times the two requests a tab repeats by itself, `edit` and `since`. Each waits 12 s plus the time its bytes take at 128 kbit/s. Once an answer starts to arrive, it gets 12 s plus the time the largest one takes at that speed. Each request given up doubles the next wait on its route, with no ceiling, until one is answered: so a link that carries any bytes at all gets a large edit through in the end. 12 s is past the 10 s Chrome takes to find a dead HTTP/2 connection by its own ping, so a request sent on a dead connection moves to a new one by itself.

A held catch-up waits 85 s. The server ends one that finds nothing at 75 s (`editorHold` in `apps/api/src/doom/doom-route.ts`), so a live connection never reaches the 85 s, and a proxy that cuts a held request at 100 s or later never sees one. A tab that a person comes back to asks again at once when its last question is over 12 s old.

Opening and creating a deck and undoing a run have no limit of ours: the person asked for them and can ask again, and on a slow link a deck's answer waits behind the page's own fonts and pictures.

A request given up is a `TypeError` with no status: the tab says it cannot reach AirDesign, keeps the edit, and sends it again. The server knows each edit by its `once`, so one it already took lands once.

`answer-limit.test.ts` holds the waits, a 950,000-byte edit at 0.4 Mbit/s sent in one try and at 1 kbit/s landed by the eighth, and an edit whose answer was lost stored once. `tests/follow-retry-replay.test.ts` drives a connection that dies with no word at every step of a save, through these limits.
