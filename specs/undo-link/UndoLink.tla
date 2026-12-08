---- MODULE UndoLink ----
\* One block's link to its data, between a person's tab and another tab (`drain`, `apply` and `turn` in
\* packages/live/src/doom-deck.ts, `onStanding` in packages/live/src/turn-replay.ts, `releasedBases` in
\* packages/live/src/doom-queue.ts). The person moves a layer inside the block, which unlinks it, then undoes that,
\* then changes the block's data, which needs it linked. Each step lands at once when the tab is online with
\* nothing queued, and otherwise waits in the queue and is sent one at a time once the tab is back. The other tab,
\* which may not have caught up, unlinks the block once at any time, and its write lands at once.
\* An undo sent after its step landed is worked out again from what the server held just before that step, so it
\* puts back the server's link, not the one the tab showed. It writes the link only while the step is the link's
\* last writer. A queued data change read the link the tab's undo showed: it lands only while that undo is still the
\* link's last writer and put back the link the tab showed. Otherwise it is refused and the person is told.
\* link is what the server holds: 0 unlinked, 1 linked to the first data, 2 linked to the changed data. by is the
\* link's last writer: 0 the file, 1 the person's unlink, 2 their undo, 3 their data change, 4 the other tab. before is
\* the link the server held just before the person's unlink landed. moved is 1 while the layer sits where the person
\* moved it. vLink, vBy and vMoved are what the tab shows, and vBefore the link the tab's step records it replaced:
\* what the tab showed, until the step lands and the tab learns what the server held. made counts the person's
\* steps, queue holds those not yet sent, oldest first. changed is TRUE once the data change landed, told once the
\* tab was told it was refused.
\* Out of scope: redo, other layers and props, and refusals other than a stale link. The other tab's look and its
\* other writes inside the block are in `tests/block-links-tabs.test.ts`.
EXTENDS Naturals, Sequences

VARIABLES link, by, before, moved, vLink, vBy, vBefore, vMoved, online, wentOff, made, queue, other, changed, told

vars == <<link, by, before, moved, vLink, vBy, vBefore, vMoved, online, wentOff, made, queue, other, changed, told>>

TypeOK ==
  /\ link \in 0..2 /\ by \in 0..4 /\ before \in 0..2 /\ moved \in 0..1
  /\ vLink \in 0..2 /\ vBy \in 0..4 /\ vBefore \in 0..2 /\ vMoved \in 0..1
  /\ {online, wentOff, other, changed, told} \subseteq BOOLEAN /\ made \in 0..3 /\ Len(queue) <= 3

Init ==
  /\ link = 1 /\ by = 0 /\ before = 0 /\ moved = 0 /\ vLink = 1 /\ vBy = 0 /\ vBefore = 0 /\ vMoved = 0
  /\ online = TRUE /\ wentOff = FALSE /\ made = 0 /\ queue = <<>> /\ other = FALSE /\ changed = FALSE /\ told = FALSE

\* What the server does with the person's step e when it arrives.
Land(e) ==
  CASE e = 1 -> /\ moved' = 1 /\ link' = 0 /\ by' = 1 /\ before' = link
                /\ UNCHANGED <<changed, told>>
    [] e = 2 -> /\ moved' = 0 /\ link' = (IF by = 1 THEN before ELSE link) /\ by' = (IF by = 1 THEN 2 ELSE by)
                /\ UNCHANGED <<before, changed, told>>
    [] OTHER -> IF by = 2 /\ link = 1
                  THEN /\ link' = 2 /\ by' = 3 /\ changed' = TRUE /\ UNCHANGED <<moved, before, told>>
                  ELSE /\ told' = TRUE /\ UNCHANGED <<link, by, before, moved, changed>>

Shown(e) ==
  CASE e = 1 -> vLink' = 0 /\ vBy' = 1 /\ vBefore' = vLink /\ vMoved' = 1
    [] e = 2 -> /\ vLink' = (IF vBy = 1 THEN vBefore ELSE vLink) /\ vBy' = (IF vBy = 1 THEN 2 ELSE vBy)
                /\ vMoved' = 0 /\ UNCHANGED vBefore
    [] OTHER -> vLink' = 2 /\ vBy' = 3 /\ vMoved' = vMoved /\ UNCHANGED vBefore

Agree == vLink' = link' /\ vBy' = by' /\ vMoved' = moved'
Learned(e) == vBefore' = (IF e = 1 THEN link ELSE vBefore)

Made(e) ==
  IF online /\ queue = <<>>
    THEN Land(e) /\ Agree /\ Learned(e) /\ UNCHANGED queue
    ELSE Shown(e) /\ queue' = Append(queue, e) /\ UNCHANGED <<link, by, before, moved, changed, told>>

Move == /\ made = 0 /\ vLink # 0 /\ made' = 1 /\ Made(1) /\ UNCHANGED <<online, wentOff, other>>
Undo == /\ made = 1 /\ made' = 2 /\ Made(2) /\ UNCHANGED <<online, wentOff, other>>
ChangeData == /\ made = 2 /\ vLink # 0 /\ made' = 3 /\ Made(3) /\ UNCHANGED <<online, wentOff, other>>

\* Once the person's unlink lands, the tab learns the link the server held before it and works its queued undo out
\* again: where that link is not the one the tab showed, the undo now puts back the server's link. A data change
\* queued after it still shows on top until the server answers it.
Rederived ==
  IF queue = <<1, 2>> /\ link # vBefore THEN vLink' = link /\ vBy' = 2 ELSE UNCHANGED <<vLink, vBy>>

Send ==
  /\ online /\ queue # <<>>
  /\ Land(Head(queue)) /\ queue' = Tail(queue)
  /\ Learned(Head(queue))
  /\ IF Tail(queue) = <<>> THEN Agree ELSE Rederived /\ UNCHANGED vMoved
  /\ UNCHANGED <<online, wentOff, made, other>>

OtherUnlinks ==
  /\ ~other /\ other' = TRUE /\ link' = 0 /\ by' = 4
  /\ IF online /\ queue = <<>> THEN vLink' = 0 /\ vBy' = 4 ELSE UNCHANGED <<vLink, vBy>>
  /\ UNCHANGED <<before, moved, vBefore, vMoved, online, wentOff, made, queue, changed, told>>

GoOffline ==
  /\ online /\ ~wentOff /\ online' = FALSE /\ wentOff' = TRUE
  /\ UNCHANGED <<link, by, before, moved, vLink, vBy, vBefore, vMoved, made, queue, other, changed, told>>

Reconnect ==
  /\ ~online /\ online' = TRUE
  /\ IF queue = <<>> THEN vLink' = link /\ vBy' = by /\ vMoved' = moved ELSE UNCHANGED <<vLink, vBy, vMoved>>
  /\ UNCHANGED <<link, by, before, moved, vBefore, wentOff, made, queue, other, changed, told>>

Next == Move \/ Undo \/ ChangeData \/ Send \/ OtherUnlinks \/ GoOffline \/ Reconnect

Spec == Init /\ [][Next]_vars

Settled == online /\ queue = <<>>

\* Once everything has landed, a block the other tab unlinked stays unlinked: no undo or data change of the person's
\* links it again.
NoLinkBack == Settled /\ other => link = 0

\* With no other tab in the way, the undo links the block again and puts the layer back, and the data change lands.
UndoTakesBack == Settled /\ ~other /\ made = 2 => link = 1 /\ moved = 0
DataLands == Settled /\ ~other /\ made = 3 => link = 2

\* A data change that did not land was refused where the person can see it.
ToldWhenRefused == Settled /\ made = 3 => changed \/ told

\* The tab shows what the server holds once its queue is empty.
Agreed == Settled => vLink = link /\ vBy = by /\ vMoved = moved

====
