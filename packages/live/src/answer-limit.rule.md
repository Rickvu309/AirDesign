# An edit and a catch-up end when nobody answers, and a slow link always gets them through

`answerLimit` in `answer-limit.ts` times the two requests a tab repeats by itself, `edit` and `since`. Each waits 12 s plus the time its bytes take at 32 kbit/s. Once an answer starts to arrive, it gets 12 s plus the time the largest one takes at that speed. Each request given up doubles the next wait on its route until one is answered, up to 36 s plus the time its bytes take at 1 kbit/s. So a link that carries 1 kbit/s gets the largest edit through in the end, and a small request on a line that was dead for an hour still waits under 40 s: with the 30 s pause after it, the tab is back within about 70 s of the line. An answer that started and stopped has a doubling of its own, so a dead line never lengthens it. 12 s is past the 10 s Chrome takes to find a dead HTTP/2 connection by its own ping, so a request sent on a dead connection moves to a new one by itself.

A held catch-up waits 85 s. The server ends one that finds nothing at 75 s (`editorHold` in `apps/api/src/doom/doom-route.ts`), so a live connection never reaches the 85 s, and a proxy that cuts a held request at 100 s or later never sees one. A tab that a person comes back to asks again at once when the question it holds is over 12 s old, and lets a catch-up finish: cutting one on every return would keep a large one from ever arriving.

Opening and creating a deck and undoing a run have no limit of ours: the person asked for them and can ask again, and on a slow link a deck's answer waits behind the page's own fonts and pictures.

A request given up is a `TypeError` with no status: the tab says it cannot reach AirDesign, keeps the edit, and sends it again. The server knows each edit by its `once`, so one it already took lands once.

`answer-limit.test.ts` holds the waits, a 950,000-byte edit at 40 kbit/s sent in one try and at 1 kbit/s landed by the sixth, a save within 70 s of a line that was silent for up to 15 minutes, and an edit whose answer was lost stored once. `tests/follow-retry-replay.test.ts` drives a connection that dies with no word at every step of a save, through these limits.
