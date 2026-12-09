---- MODULE QueuedFollow ----
\* A person changes a block's data twice while both edits wait to send, and another tab changes it once
\* (`queueEditOn`, `followedEdit`, `shownAfter`, `landed` and `dropped` in packages/live/src/doom-queue.ts, `drain` in
\* packages/live/src/doom-deck.ts). A data change lands only on the link base it read. An edit made while an earlier one waits
\* reads that edit, so its base names a waiting edit until that one lands. The tab shows each waiting edit with the
\* base it will be sent with, following a base that names a waiting edit to that edit's place in the view, so it shows
\* what the server will hold once they land. The server refuses an edit on a stale base and tells the person; an edit
\* whose base named a refused edit goes with it.
\* val is the block's data on the server and by its last writer: 0 the file, 1 the person's first, 2 their second,
\* 3 the other tab. kBy is that writer as the tab last caught up with it. queue holds the person's edits not yet sent,
\* oldest first, each with the writer whose data it read. vBy is the writer whose data the tab shows. made counts
\* the person's edits, told the refusals the tab was told of. other says the other tab has changed the data, and
\* moved that it has changed another layer the tab has not caught up with, which makes the tab work its view out again.
\* Out of scope: undo and redo, which the tab works out again before it sends them (`tests/undo-behind-replay.test.ts`),
\* and values a person types or picks, which the tab shows as theirs until the server answers.
EXTENDS Naturals, Sequences

VARIABLES val, by, kBy, queue, vBy, made, told, other, moved, elsewhere

vars == <<val, by, kBy, queue, vBy, made, told, other, moved, elsewhere>>

Writers == 0..3

TypeOK ==
  /\ val \in Writers /\ by \in Writers /\ kBy \in Writers /\ vBy \in Writers /\ Len(queue) <= 2
  /\ \A i \in 1..Len(queue) : queue[i][1] \in 1..2 /\ queue[i][2] \in Writers
  /\ made \in 0..2 /\ told \in 0..2 /\ {other, moved, elsewhere} \subseteq BOOLEAN

Init ==
  /\ val = 0 /\ by = 0 /\ kBy = 0 /\ queue = <<>> /\ vBy = 0 /\ made = 0 /\ told = 0 /\ other = FALSE
  /\ moved = FALSE /\ elsewhere = FALSE

RECURSIVE Fold(_, _)
Fold(q, b) == IF q = <<>> THEN b ELSE Fold(Tail(q), IF b = Head(q)[2] THEN Head(q)[1] ELSE b)

RECURSIVE Without(_, _)
Without(q, gone) ==
  IF q = <<>> THEN <<>>
  ELSE IF Head(q)[2] \in gone THEN Without(Tail(q), gone \union {Head(q)[1]})
  ELSE <<Head(q)>> \o Without(Tail(q), gone)

ChangeData(e) ==
  /\ made = e - 1 /\ made' = e
  /\ queue' = Append(queue, <<e, vBy>>)
  /\ vBy' = e
  /\ UNCHANGED <<val, by, kBy, told, other, moved, elsewhere>>

OtherChangesData ==
  /\ ~other /\ made >= 1 /\ other' = TRUE /\ val' = 3 /\ by' = 3
  /\ UNCHANGED <<kBy, queue, vBy, made, told, moved, elsewhere>>

OtherElsewhere ==
  /\ ~elsewhere /\ elsewhere' = TRUE /\ moved' = TRUE
  /\ UNCHANGED <<val, by, kBy, queue, vBy, made, told, other>>

CatchUp ==
  /\ kBy # by \/ moved
  /\ kBy' = by /\ moved' = FALSE /\ vBy' = Fold(queue, by)
  /\ UNCHANGED <<val, by, queue, made, told, other, elsewhere>>

\* The oldest waiting edit is sent and the tab catches up with the answer.
Send ==
  /\ queue # <<>>
  /\ LET e == Head(queue)
         lands == by = e[2]
         rest == IF lands THEN Tail(queue) ELSE Without(Tail(queue), {e[1]})
     IN /\ val' = (IF lands THEN e[1] ELSE val) /\ by' = (IF lands THEN e[1] ELSE by)
        /\ told' = told + Len(queue) - Len(rest) - (IF lands THEN 1 ELSE 0)
        /\ queue' = rest
        /\ kBy' = by' /\ moved' = FALSE /\ vBy' = Fold(rest, by')
  /\ UNCHANGED <<made, other, elsewhere>>

Next == ChangeData(1) \/ ChangeData(2) \/ OtherChangesData \/ OtherElsewhere \/ CatchUp \/ Send

Spec == Init /\ [][Next]_vars

Settled == queue = <<>> /\ kBy = by /\ ~moved

\* Once the tab has caught up, it shows the data the server will hold when its waiting edits have landed.
ShowsWhatLands == kBy = by /\ ~moved => vBy = Fold(queue, by)

\* With no other tab in the way, the person's last data change lands and nobody is told of a refusal.
LastLands == Settled /\ made = 2 /\ ~other => by = 2 /\ told = 0

\* The tab shows what the server holds once it has caught up with an empty queue.
Agreed == Settled => vBy = by

====
