---- MODULE UndoBehind ----
\* A person's tab that is behind the server renames a layer and undoes it, while another writer renames the same
\* layer (`drain`, `apply` and `standOnly` in packages/live/src/doom-deck.ts, `relayLanded`, `landedOnHeld` and
\* `onStanding` in packages/live/src/turn-replay.ts). The person's steps wait in the tab's queue and the tab sends
\* them one at a time. Each send lands and the tab catches up with the server, which tells it what the server held
\* just before its step landed, so an undo puts that back and not what the tab showed. Another tab may restore a
\* layer this tab never had; an edit the tab cannot fold makes it reopen the deck, and it still learns that from the
\* layers it holds. A tab may also learn that its rename landed by reopening the deck (`resync`): it reads the edits
\* it missed from the log and learns from them (`reopenGap`). When it cannot read them, it marks the step unread, so
\* Ctrl+Z on it tells the person it cannot undo and writes nothing, and it sets a queued undo aside. A queued undo is worked out again from it as soon as its step lands; the person may touch the
\* deck while that runs, and then it runs again, at most three times: the fourth run takes no turns, so nothing can
\* come between and the undo is sent.
\* name is the layer's name on the server: 0 the file's, 1 the other writer's, 2 the person's. by is its last writer:
\* 0 the file, 1 the other writer, 2 the person's rename, 3 their undo. held is the name the server held just before
\* the rename landed, 3 until it lands. vName and vBy are what the tab shows. vBefore is the name the rename's step
\* records it replaced: what the tab showed, until the tab learns what the server held. queue holds the person's
\* steps not yet landed, oldest first: 1 the rename, 2 the undo. undoTo is the name the queued undo writes. behind is
\* TRUE while the server has edits the tab has not caught up with, and unfolded while one of them restores a layer the
\* tab never had. otherAfter is TRUE when the other writer's rename landed after the person's. reruns counts the times
\* the queued undo was worked out again because an edit landed while it ran. unread is TRUE once the tab reopened and
\* could not read what the server held before the rename.
\* Out of scope: redo, run undo (`packages/doom/src/tests/invert-run.test.ts`), refusals other than a stale base, and
\* a queued edit that relied on a refused edit's detach (`packages/live/src/doom-undo-behind.test.ts`).
EXTENDS Naturals, Sequences

VARIABLES name, by, held, vName, vBy, vBefore, queue, made, undoTo, behind, unfolded, otherAfter, other, restored, reruns,
  unread

vars ==
  <<name, by, held, vName, vBy, vBefore, queue, made, undoTo, behind, unfolded, otherAfter, other, restored, reruns,
    unread>>

TypeOK ==
  /\ name \in 0..2 /\ by \in 0..3 /\ held \in 0..3 /\ vName \in 0..2 /\ vBy \in 0..3 /\ vBefore \in 0..2
  /\ made \in 0..2 /\ undoTo \in 0..2 /\ Len(queue) <= 2 /\ reruns \in 0..3
  /\ {behind, unfolded, otherAfter, other, restored, unread} \subseteq BOOLEAN

Init ==
  /\ name = 0 /\ by = 0 /\ held = 3 /\ vName = 0 /\ vBy = 0 /\ vBefore = 0 /\ queue = <<>> /\ made = 0
  /\ undoTo = 0 /\ behind = FALSE /\ unfolded = FALSE /\ otherAfter = FALSE /\ other = FALSE
  /\ restored = FALSE /\ reruns = 0 /\ unread = FALSE

Rename ==
  /\ made = 0 /\ made' = 1 /\ queue' = Append(queue, 1) /\ vBefore' = vName /\ vName' = 2 /\ vBy' = 2
  /\ UNCHANGED <<name, by, held, undoTo, behind, unfolded, otherAfter, other, restored, reruns, unread>>

\* The tab works the undo out from what it shows: with the person's rename no longer the last writer it shows,
\* there is nothing to undo. An unread step is taken off and the person is told the tab cannot undo it.
Undo ==
  /\ made = 1 /\ made' = 2
  /\ IF vBy = 2 /\ ~unread
       THEN queue' = Append(queue, 2) /\ undoTo' = vBefore /\ vName' = vBefore /\ vBy' = 3
       ELSE UNCHANGED <<queue, undoTo, vName, vBy>>
  /\ UNCHANGED <<name, by, held, vBefore, behind, unfolded, otherAfter, other, restored, reruns, unread>>

OtherRenames ==
  /\ ~other /\ other' = TRUE /\ name' = 1 /\ by' = 1 /\ behind' = TRUE /\ otherAfter' = (held # 3)
  /\ UNCHANGED <<held, vName, vBy, vBefore, queue, made, undoTo, unfolded, restored, reruns, unread>>

Restore ==
  /\ ~restored /\ restored' = TRUE /\ behind' = TRUE /\ unfolded' = TRUE
  /\ UNCHANGED <<name, by, held, vName, vBy, vBefore, queue, made, undoTo, otherAfter, other, reruns, unread>>

Follow ==
  /\ behind /\ queue = <<>> /\ behind' = FALSE /\ unfolded' = FALSE /\ vName' = name /\ vBy' = by
  /\ UNCHANGED <<name, by, held, vBefore, queue, made, undoTo, otherAfter, other, restored, reruns, unread>>

\* The rename lands and the tab catches up: it learns the name the server held just before it, by folding what it
\* caught up with, or, when it must reopen, by folding the layers it holds. A queued undo now puts that name back.
LandRename ==
  /\ held' = name /\ name' = 2 /\ by' = 2 /\ vBefore' = name
  /\ IF Tail(queue) = <<>>
       THEN vName' = 2 /\ vBy' = 2 /\ UNCHANGED undoTo
       ELSE undoTo' = name /\ vName' = name /\ vBy' = 3

\* The undo lands only while the rename is still the name's last writer. Otherwise the server refuses it, the tab
\* catches up, works it out again, finds nothing to undo and drops it.
LandUndo ==
  /\ IF by = 2 THEN name' = undoTo /\ by' = 3 ELSE UNCHANGED <<name, by>>
  /\ vName' = name' /\ vBy' = by'
  /\ UNCHANGED <<held, vBefore, undoTo>>

Landed ==
  /\ IF Head(queue) = 1 THEN LandRename ELSE LandUndo
  /\ queue' = Tail(queue) /\ behind' = FALSE /\ unfolded' = FALSE
  /\ UNCHANGED <<made, otherAfter, other, restored, unread>>

Send == queue # <<>> /\ Landed /\ UNCHANGED reruns

\* The rename lands and the tab learns it by reopening the deck. When it reads the edits it missed, it learns the name
\* the server held just before the rename, as a catch-up does. When it cannot, it marks the step unread, sets a queued
\* undo aside and shows what the server holds.
SendReopen(read) ==
  /\ queue # <<>> /\ Head(queue) = 1
  /\ IF read
       THEN LandRename /\ queue' = Tail(queue) /\ UNCHANGED unread
       ELSE /\ held' = name /\ name' = 2 /\ by' = 2 /\ vName' = 2 /\ vBy' = 2 /\ queue' = <<>> /\ unread' = TRUE
            /\ UNCHANGED <<vBefore, undoTo>>
  /\ behind' = FALSE /\ unfolded' = FALSE
  /\ UNCHANGED <<made, otherAfter, other, restored, reruns>>

\* The rename lands with the undo queued behind it, and an agent lands touches edits while the tab works that undo out
\* again. When the server held what the tab showed there is nothing to work out. Otherwise each landed edit makes it
\* run again, until the third rerun, after which it runs without a break.
SendTouched(touches) ==
  /\ queue = <<1, 2>> /\ Landed
  /\ reruns' = IF name = vBefore THEN 0 ELSE IF touches > 3 THEN 3 ELSE touches

Next ==
  \/ Rename \/ Undo \/ OtherRenames \/ Restore \/ Follow \/ Send \/ \E read \in BOOLEAN : SendReopen(read)
  \/ \E touches \in 1..4 : SendTouched(touches)

Spec == Init /\ [][Next]_vars

Settled == queue = <<>> /\ ~behind

\* Once everything has landed, the undo has put back the name the server held just before the rename landed, unless
\* the other writer renamed the layer after it, and then that rename stays. An unread step writes nothing: the rename
\* stays, and the person was told.
UndoPutsServerBack ==
  Settled /\ made = 2 => name = (IF otherAfter THEN 1 ELSE IF unread THEN 2 ELSE held)

\* The rename lands unless the other writer renamed after it.
RenameLands == Settled /\ made = 1 => name = (IF otherAfter THEN 1 ELSE 2)

\* However often an agent lands an edit, the queued undo runs again at most three times.
ReworkEnds == reruns <= 3

\* The tab shows what the server holds once it has caught up with an empty queue.
Agreed == Settled => vName = name /\ vBy = by

====
