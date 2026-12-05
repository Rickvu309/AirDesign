---- MODULE DeckWake ----
\* A tab's held catch-up (heldSince in apps/api/src/doom/doom-route.ts) waits on the server's one deck listener
\* (DeckListen in apps/api/src/platform/listen.ts) while edits land and the listener's Postgres connection drops.
\* rev is the deck's rev; the tab asked from rev 0, so a read that finds a later rev answers at once.
\* conn is the listener's connection: "connecting" until Postgres accepts it, "listening" once `listen deck` ran
\* (Postgres now sends it each commit's notification), and "trusted" once `listen aira` ran too, the moment the
\* listener takes the connection as its own and wakes every waiter (wakeEveryone). A notification that arrives on a
\* connection the listener does not trust is ignored. A dropped connection loses the notifications on their way and
\* the listener connects again at once (fail, then ensure).
\* sent is the number of notifications on their way to the connection.
\* The catch-up loops: it registers its waiter (listen.wait), waits until the listener is trusted (listen.ready),
\* reads the deck (sinceDoom), and answers if the read found a later rev. Otherwise it parks until its waiter is
\* woken, then loops. w is where it is: "idle" before it registers, "ready" waiting for the listener, "reading",
\* "parked", or "answered". seen is the rev its last read found and woken whether its waiter was woken this loop.
\* Out of scope: the screenshot lease that also ends a park, a tab that leaves, and the aira topic, which Stop
\* models.
EXTENDS Integers

VARIABLES rev, conn, sent, drops, w, seen, woken

vars == <<rev, conn, sent, drops, w, seen, woken>>

TypeOK ==
  /\ rev \in 0..2 /\ conn \in {"connecting", "listening", "trusted"} /\ sent \in 0..2 /\ drops \in 0..2
  /\ w \in {"idle", "ready", "reading", "parked", "answered"} /\ seen \in 0..2 /\ woken \in BOOLEAN

Init ==
  /\ rev = 0 /\ conn = "trusted" /\ sent = 0 /\ drops = 0
  /\ w = "idle" /\ seen = 0 /\ woken = FALSE

Waiting == w \in {"ready", "reading", "parked"}
Wake == woken' = (woken \/ Waiting)

Commit ==
  /\ rev < 2
  /\ rev' = rev + 1
  /\ sent' = IF conn \in {"listening", "trusted"} THEN sent + 1 ELSE sent
  /\ UNCHANGED <<conn, drops, w, seen, woken>>

Deliver ==
  /\ sent > 0
  /\ sent' = sent - 1
  /\ IF conn = "trusted" THEN Wake ELSE UNCHANGED woken
  /\ UNCHANGED <<rev, conn, drops, w, seen>>

Drop ==
  /\ drops < 2
  /\ drops' = drops + 1 /\ conn' = "connecting" /\ sent' = 0
  /\ UNCHANGED <<rev, w, seen, woken>>

Listen ==
  /\ conn = "connecting"
  /\ conn' = "listening"
  /\ UNCHANGED <<rev, sent, drops, w, seen, woken>>

Trust ==
  /\ conn = "listening"
  /\ conn' = "trusted"
  /\ Wake
  /\ UNCHANGED <<rev, sent, drops, w, seen>>

Register ==
  /\ w = "idle"
  /\ w' = "ready" /\ woken' = FALSE
  /\ UNCHANGED <<rev, conn, sent, drops, seen>>

Ready ==
  /\ w = "ready" /\ conn = "trusted"
  /\ w' = "reading"
  /\ UNCHANGED <<rev, conn, sent, drops, seen, woken>>

Read ==
  /\ w = "reading"
  /\ seen' = rev
  /\ w' = IF rev > 0 THEN "answered" ELSE "parked"
  /\ UNCHANGED <<rev, conn, sent, drops, woken>>

Woke ==
  /\ w = "parked" /\ woken
  /\ w' = "idle"
  /\ UNCHANGED <<rev, conn, sent, drops, seen, woken>>

Next == Commit \/ Deliver \/ Drop \/ Listen \/ Trust \/ Register \/ Ready \/ Read \/ Woke

Spec == Init /\ [][Next]_vars

\* Once the listener is trusted and no notification is on its way, no catch-up stays parked behind an edit that
\* already landed: its waiter was woken.
NoParkedBehind == (conn = "trusted" /\ sent = 0 /\ w = "parked" /\ rev > seen) => woken

====
