---- MODULE NewerReload ----
\* An open tab runs the code it loaded, at deck format code. The API (server) and the web bundle (web) each move to
\* format 2 once, in either order. Every answer carries the server's format, and a tab whose code is lower refuses
\* the answer as newer before it reads it (decode in packages/catalog/src/doom-wire.ts), so it never reads a deck or
\* an edit newer code wrote.
\* queue is the tab's unsent edits, in order (connected in packages/live/src/doom-deck.ts). writes is the device
\* writes not yet committed, each a copy of the queue (keepDoom in packages/live/src/doom-storage.ts), and device is
\* the queue the device holds. waiting counts the writes the send must see committed before it sends the next edit.
\* taken is the edits the server holds, once each (onces). newer says the tab heard a newer answer: it stops sending
\* and reading. busy is a gesture, a text edit, an agent run, present mode or an export, which ends in an edit.
\* Stale says the served web bundle carries a higher reload stamp than the tab's code. The worker in
\* apps/web/worker/api-forward.ts stamps every answer and the tab polls without pause, so the tab hears it at once
\* (staleBuild in packages/live/src/stale-build.ts). Stale never stops sending; the tab only reloads at the same quiet
\* moment. A reload may land on the code it left (a cached page, or a deploy that still serves both bundles); the
\* person's own Reload lands on the served bundle.
\* The tab reloads only when nothing is busy and the device holds every edit (useNewerReload in
\* apps/web/src/lib/newer-build.ts), and only once from a given code (reloadOnce): reloaded is the code it last
\* reloaded from. A reload that brings back the same code gives up (stuck) and shows one notice. The person may then
\* press Reload, which waits for the device in the same way.
\* Out of scope: two tabs (each holds its own queue and guard), a lost answer or lost request (follow-retry), a
\* write the device refuses (the tab then never reloads and says the device failed), and edit order (read-base).
EXTENDS Integers, Sequences

Edits == {"e1", "e2"}

VARIABLES code, web, server, queue, writes, device, waiting, taken, made, newer, busy, reloaded, stuck

vars == <<code, web, server, queue, writes, device, waiting, taken, made, newer, busy, reloaded, stuck>>

Held(s) == {s[i] : i \in 1..Len(s)}

TypeOK ==
  /\ code \in 1..2 /\ web \in 1..2 /\ server \in 1..2
  /\ queue \in Seq(Edits) /\ Len(queue) <= 2
  /\ writes \in Seq(Seq(Edits)) /\ Len(writes) <= 4
  /\ device \in Seq(Edits) /\ waiting \in 0..4
  /\ taken \subseteq Edits /\ made \subseteq Edits
  /\ newer \in BOOLEAN /\ busy \in BOOLEAN /\ stuck \in BOOLEAN
  /\ reloaded \in 0..2

Init ==
  /\ code = 1 /\ web = 1 /\ server = 1
  /\ queue = <<>> /\ writes = <<>> /\ device = <<>> /\ waiting = 0
  /\ taken = {} /\ made = {}
  /\ newer = FALSE /\ busy = FALSE /\ reloaded = 0 /\ stuck = FALSE

ShipServer ==
  /\ server = 1 /\ server' = 2
  /\ UNCHANGED <<code, web, queue, writes, device, waiting, taken, made, newer, busy, reloaded, stuck>>

ShipWeb ==
  /\ web = 1 /\ web' = 2
  /\ UNCHANGED <<code, server, queue, writes, device, waiting, taken, made, newer, busy, reloaded, stuck>>

Grab ==
  /\ ~busy /\ made # Edits
  /\ busy' = TRUE
  /\ UNCHANGED <<code, web, server, queue, writes, device, waiting, taken, made, newer, reloaded, stuck>>

LetGo ==
  /\ busy
  /\ LET e == IF "e1" \in made THEN "e2" ELSE "e1"
     IN /\ made' = made \cup {e}
        /\ queue' = Append(queue, e)
        /\ writes' = Append(writes, queue')
  /\ busy' = FALSE
  /\ UNCHANGED <<code, web, server, device, waiting, taken, newer, reloaded, stuck>>

Store ==
  /\ writes # <<>>
  /\ device' = Head(writes) /\ writes' = Tail(writes)
  /\ waiting' = IF waiting > 0 THEN waiting - 1 ELSE 0
  /\ UNCHANGED <<code, web, server, queue, taken, made, newer, busy, reloaded, stuck>>

Send ==
  /\ queue # <<>> /\ ~newer /\ waiting = 0
  /\ taken' = taken \cup {Head(queue)}
  /\ IF server > code
     THEN /\ newer' = TRUE
          /\ UNCHANGED <<queue, writes, waiting>>
     ELSE /\ queue' = Tail(queue)
          /\ writes' = Append(writes, queue')
          /\ waiting' = Len(writes')
          /\ UNCHANGED newer
  /\ UNCHANGED <<code, web, server, device, made, busy, reloaded, stuck>>

Read ==
  /\ ~newer /\ server > code
  /\ newer' = TRUE
  /\ UNCHANGED <<code, web, server, queue, writes, device, waiting, taken, made, busy, reloaded, stuck>>

Quiet == ~busy /\ writes = <<>>

Stale == web > code

Reopen(landed) ==
  /\ code' = landed /\ queue' = device /\ newer' = FALSE /\ stuck' = FALSE /\ waiting' = 0
  /\ UNCHANGED <<web, server, writes, device, taken, made, busy>>

Reload ==
  /\ (newer \/ Stale) /\ ~stuck /\ Quiet /\ reloaded # code
  /\ reloaded' = code
  /\ \E landed \in {code, web} : Reopen(landed)

GiveUp ==
  /\ (newer \/ Stale) /\ ~stuck /\ Quiet /\ reloaded = code
  /\ stuck' = TRUE
  /\ UNCHANGED <<code, web, server, queue, writes, device, waiting, taken, made, newer, busy, reloaded>>

Press ==
  /\ stuck /\ Quiet
  /\ UNCHANGED reloaded
  /\ Reopen(web)

Next == ShipServer \/ ShipWeb \/ Grab \/ LetGo \/ Store \/ Send \/ Read \/ Reload \/ GiveUp \/ Press

Spec ==
  /\ Init /\ [][Next]_vars
  /\ WF_vars(ShipServer) /\ WF_vars(ShipWeb) /\ WF_vars(LetGo) /\ WF_vars(Store) /\ WF_vars(Send)
  /\ WF_vars(Read) /\ WF_vars(Reload) /\ WF_vars(GiveUp) /\ WF_vars(Press)

NoEditLost == \A e \in made : e \in taken \/ e \in Held(queue)

CurrentNeverStops == code >= server /\ ~Stale => ~newer /\ ~stuck

NoSecondReload == reloaded = code => ~ENABLED Reload

EveryEditTaken == \A e \in Edits : (e \in made) ~> (e \in taken /\ e \notin Held(queue))
====
