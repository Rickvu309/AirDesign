---- MODULE UndoLink ----
\* One block's link to its data, between a person's tab and another tab (`drain`, `apply` and `turn` in
\* packages/live/src/doom-deck.ts, `onStanding` in packages/live/src/turn-replay.ts, `releasedBases` in
\* packages/live/src/doom-queue.ts). The person moves a layer inside the block, which unlinks it, then undoes that,
\* then changes the block's data, which needs it linked. Each step lands at once when the tab is online with
\* nothing queued, and otherwise waits in the queue and is sent one at a time once the tab is back. The other tab,
\* which may not have caught up, unlinks the block once at any time, and its write lands at once. It may also, once,
\* resize another layer inside the block while it still shows the person's unlink: while that unlink is the link's
\* last writer, or after the person's undo linked the block again. Its resize carries no unlink of its own, so the
\* server works out where it lands whether it unlinks the block (`completedEdit` in
\* packages/doom/src/model/linked-block.ts, called by `editDoom` in apps/api/src/doom/doom-deck.ts).
\* An undo sent after its step landed is worked out again from what the server held just before that step, so it
\* puts back the server's link, not the one the tab showed. It writes the link only while the step is the link's
\* last writer. An undo that links the block again carries the newest revision of the block it read, counting only
\* what the server had confirmed (`blockRead` in packages/doom/src/history/link-back.ts, `queueEditOn` in
\* packages/live/src/doom-queue.ts); the server refuses it as stale when a layer inside changed after that read
\* (`relinkedOver`, called by `write` in packages/doom/src/history/apply-edit.ts), and the tab catches up and works
\* the undo out again, which leaves the block unlinked. A queued data change read the link the tab's undo showed: it lands only while that undo is still the
\* link's last writer and put back the link the tab showed. Otherwise it is refused and the person is told.
\* link is what the server holds: 0 unlinked, 1 linked to the first data, 2 linked to the changed data. by is the
\* link's last writer: 0 the file, 1 the person's unlink, 2 their undo, 3 their data change, 4 the other tab's unlink,
\* 5 the unlink the server added to the other tab's resize. before is
\* the link the server held just before the person's unlink landed. moved is 1 while the layer sits where the person
\* moved it. vLink, vBy and vMoved are what the tab shows, and vBefore the link the tab's step records it replaced:
\* what the tab showed, until the step lands and the tab learns what the server held. made counts the person's
\* steps, queue holds those not yet sent, oldest first. changed is TRUE once the data change landed, told once the
\* tab was told it was refused. resized is TRUE once the other tab resized a layer inside the unlinked block, and
\* vReshaped once the tab has caught up with that. knew is what the tab knew of it when its undo landed: an undo
\* that knew leaves the block unlinked. overLink is TRUE once that resize landed on a linked block.
\* Out of scope: redo, other layers and props, and refusals other than a stale link. The other tab's look and its
\* other writes inside the block are in `tests/block-links-tabs.test.ts`.
EXTENDS Naturals, Sequences

VARIABLES link, by, before, moved, vLink, vBy, vBefore, vMoved, online, wentOff, made, queue, other, changed, told,
  resized, vReshaped, knew, overLink

vars ==
  <<link, by, before, moved, vLink, vBy, vBefore, vMoved, online, wentOff, made, queue, other, changed, told,
    resized, vReshaped, knew, overLink>>

TypeOK ==
  /\ link \in 0..2 /\ by \in 0..5 /\ before \in 0..2 /\ moved \in 0..1
  /\ vLink \in 0..2 /\ vBy \in 0..5 /\ vBefore \in 0..2 /\ vMoved \in 0..1
  /\ {online, wentOff, other, changed, told, resized, vReshaped, knew, overLink} \subseteq BOOLEAN
  /\ made \in 0..3 /\ Len(queue) <= 3

Init ==
  /\ link = 1 /\ by = 0 /\ before = 0 /\ moved = 0 /\ vLink = 1 /\ vBy = 0 /\ vBefore = 0 /\ vMoved = 0
  /\ online = TRUE /\ wentOff = FALSE /\ made = 0 /\ queue = <<>> /\ other = FALSE /\ changed = FALSE /\ told = FALSE
  /\ resized = FALSE /\ vReshaped = FALSE /\ knew = FALSE /\ overLink = FALSE

\* What the server does with the person's step e when it arrives. The undo writes the link back only while the
\* unlink is its last writer, and links the block only when no change inside it landed since: one the tab knew of
\* keeps the link off where the undo is worked out, and one it did not refuses the undo, which the tab works out
\* again once it has caught up.
Land(e) ==
  CASE e = 1 -> /\ moved' = 1 /\ link' = 0 /\ by' = 1 /\ before' = link
                /\ UNCHANGED <<changed, told, knew>>
    [] e = 2 -> /\ moved' = 0 /\ knew' = resized
                /\ link' = (IF by = 1 /\ (~resized \/ before = 0) THEN before ELSE link)
                /\ by' = (IF by = 1 /\ (~resized \/ before = 0) THEN 2 ELSE by)
                /\ UNCHANGED <<before, changed, told>>
    [] OTHER -> IF by = 2 /\ link = 1
                  THEN /\ link' = 2 /\ by' = 3 /\ changed' = TRUE /\ UNCHANGED <<moved, before, told, knew>>
                  ELSE /\ told' = TRUE /\ UNCHANGED <<link, by, before, moved, changed, knew>>

Shown(e) ==
  CASE e = 1 -> vLink' = 0 /\ vBy' = 1 /\ vBefore' = vLink /\ vMoved' = 1
    [] e = 2 -> /\ vLink' = (IF vBy = 1 /\ (~vReshaped \/ vBefore = 0) THEN vBefore ELSE vLink)
                /\ vBy' = (IF vBy = 1 /\ (~vReshaped \/ vBefore = 0) THEN 2 ELSE vBy)
                /\ vMoved' = 0 /\ UNCHANGED vBefore
    [] OTHER -> vLink' = 2 /\ vBy' = 3 /\ vMoved' = vMoved /\ UNCHANGED vBefore

Agree == vLink' = link' /\ vBy' = by' /\ vMoved' = moved' /\ vReshaped' = resized
Learned(e) == vBefore' = (IF e = 1 THEN link ELSE vBefore)

Made(e) ==
  IF online /\ queue = <<>>
    THEN Land(e) /\ Agree /\ Learned(e) /\ UNCHANGED queue
    ELSE Shown(e) /\ queue' = Append(queue, e)
         /\ UNCHANGED <<link, by, before, moved, changed, told, knew, vReshaped>>

Move == /\ made = 0 /\ vLink # 0 /\ made' = 1 /\ Made(1) /\ UNCHANGED <<online, wentOff, other, resized, overLink>>
Undo == /\ made = 1 /\ made' = 2 /\ Made(2) /\ UNCHANGED <<online, wentOff, other, resized, overLink>>
ChangeData == /\ made = 2 /\ vLink # 0 /\ made' = 3 /\ Made(3) /\ UNCHANGED <<online, wentOff, other, resized, overLink>>

\* Once the person's unlink lands, the tab learns the link the server held before it and works its queued undo out
\* again: where that link is not the one the tab showed, the undo now puts back the server's link. A queued data
\* change shows on top only while it would land: while the undo is the link's last writer and links the first data.
Rederived ==
  CASE queue = <<1, 2>> -> IF link # vBefore THEN vLink' = link /\ vBy' = 2 ELSE UNCHANGED <<vLink, vBy>>
    [] queue = <<1, 2, 3>> -> IF link = 1 THEN vLink' = 2 /\ vBy' = 3 ELSE vLink' = link /\ vBy' = 2
    [] Head(queue) = 2 /\ Tail(queue) = <<3>> ->
         IF by' = 2 /\ link' = 1 THEN vLink' = 2 /\ vBy' = 3 ELSE vLink' = link' /\ vBy' = by'
    [] OTHER -> UNCHANGED <<vLink, vBy>>

Send ==
  /\ online /\ queue # <<>>
  /\ Land(Head(queue)) /\ queue' = Tail(queue)
  /\ Learned(Head(queue))
  /\ IF Tail(queue) = <<>> THEN Agree ELSE Rederived /\ vReshaped' = resized /\ UNCHANGED vMoved
  /\ UNCHANGED <<online, wentOff, made, other, resized, overLink>>

OtherUnlinks ==
  /\ ~other /\ other' = TRUE /\ link' = 0 /\ by' = 4
  /\ IF online /\ queue = <<>> THEN vLink' = 0 /\ vBy' = 4 ELSE UNCHANGED <<vLink, vBy>>
  /\ UNCHANGED <<before, moved, vBefore, vMoved, online, wentOff, made, queue, changed, told, resized, vReshaped,
                 knew, overLink>>

OtherReshapes ==
  /\ ~resized /\ by \in {1, 2} /\ resized' = TRUE
  /\ IF link = 0 THEN UNCHANGED <<link, by, overLink>> ELSE link' = 0 /\ by' = 5 /\ overLink' = TRUE
  /\ IF online /\ queue = <<>> THEN vReshaped' = TRUE /\ vLink' = link' /\ vBy' = by'
     ELSE UNCHANGED <<vReshaped, vLink, vBy>>
  /\ UNCHANGED <<before, moved, vBefore, vMoved, online, wentOff, made, queue, other, changed, told, knew>>

GoOffline ==
  /\ online /\ ~wentOff /\ online' = FALSE /\ wentOff' = TRUE
  /\ UNCHANGED <<link, by, before, moved, vLink, vBy, vBefore, vMoved, made, queue, other, changed, told, resized,
                 vReshaped, knew, overLink>>

Reconnect ==
  /\ ~online /\ online' = TRUE
  /\ IF queue = <<>>
       THEN vLink' = link /\ vBy' = by /\ vMoved' = moved /\ vReshaped' = resized
       ELSE UNCHANGED <<vLink, vBy, vMoved, vReshaped>>
  /\ UNCHANGED <<link, by, before, moved, vBefore, wentOff, made, queue, other, changed, told, resized, knew, overLink>>

Next == Move \/ Undo \/ ChangeData \/ Send \/ OtherUnlinks \/ OtherReshapes \/ GoOffline \/ Reconnect

Spec == Init /\ [][Next]_vars

Settled == online /\ queue = <<>>

\* Once everything has landed, a block the other tab unlinked stays unlinked: no undo or data change of the person's
\* links it again.
NoLinkBack == Settled /\ other => link = 0

\* An undo worked out after the tab saw the other tab's change inside the block leaves it unlinked, so no data
\* change can redraw that change away.
NoLinkOverSeenReshape == Settled /\ knew => link = 0

\* Every undo after the other tab's change inside the block leaves it unlinked, also when that change lands after the
\* tab caught up from its unlink and before its undo lands. It fails when the server links the block as the undo was
\* sent.
NoLinkOverReshape == Settled /\ resized /\ made >= 2 => link = 0

\* With no other tab in the way, the undo links the block again and puts the layer back, and the data change lands.
\* After an undo that knew of the other tab's change, the data change is refused and the person told.
UndoTakesBack == Settled /\ ~other /\ ~resized /\ made = 2 => link = 1 /\ moved = 0
DataLands == Settled /\ ~other /\ ~knew /\ ~overLink /\ made = 3 => link = 2

\* A resize the other tab worked out while it showed the block unlinked, landing after the person's undo linked it
\* again, unlinks it where it lands, so no data change redraws the resize away.
KeepsResizeOverLink == Settled /\ overLink => link = 0

\* A data change that did not land was refused where the person can see it.
ToldWhenRefused == Settled /\ made = 3 => changed \/ told

\* The tab shows what the server holds once its queue is empty.
Agreed == Settled => vLink = link /\ vBy = by /\ vMoved = moved

====
