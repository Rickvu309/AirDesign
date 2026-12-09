---- MODULE RunUndoRework ----
\* A person presses Undo on an agent's run while the agent may still write, and the tab sends the undo later
\* (`undoRun` and `drain` in packages/live/src/doom-deck.ts, `runUndoReworker` in packages/live/src/run-undo-rework.ts, `onStanding` in
\* packages/live/src/turn-replay.ts). Each edit of the run writes a layer of its own. The tab catches up before the
\* press, so the undo takes back every edit landed by then, and it carries the revision it read for the whole deck
\* (`readBase`). The server lands it only on that revision (`landEdit` in packages/doom/src/history/apply-edit.ts) and
\* otherwise refuses it stale. A refused run undo is worked out again in place on what the server holds then, from
\* the run's log, and sent again, at most 3 times. The 4th refusal sets it aside with a notice.
\* landed counts the run's edits on the server and held is the set of those whose write the server still holds. rev
\* is the server's revision. pressed is TRUE once the person pressed Undo, queued while the undo waits to be sent,
\* base the revision it read and covers the edits it takes back. tries counts its reworks and told is TRUE once the
\* person was told it was set aside. undone is TRUE once it landed, after which the run writes no more.
\* Out of scope: other tabs' writes inside the run's layers (`packages/live/src/doom-run-undo-rework.test.ts`), the
\* person's own edits queued behind the undo, a reload (the rework needs the press, which a reload loses, so the
\* undo is set aside), and redo.
EXTENDS Naturals

CONSTANTS Edits

VARIABLES landed, held, rev, undone, pressed, queued, base, covers, tries, told

vars == <<landed, held, rev, undone, pressed, queued, base, covers, tries, told>>

TypeOK ==
  /\ landed \in 0..Edits /\ held \subseteq 1..Edits /\ rev \in 0..(Edits + 1) /\ base \in 0..(Edits + 1)
  /\ covers \subseteq 1..Edits /\ tries \in 0..3
  /\ {undone, pressed, queued, told} \subseteq BOOLEAN

Init ==
  /\ landed = 0 /\ held = {} /\ rev = 0 /\ undone = FALSE /\ pressed = FALSE /\ queued = FALSE /\ base = 0
  /\ covers = {} /\ tries = 0 /\ told = FALSE

Upto(k) == {i \in 1..Edits : i <= k}

Tab == <<pressed, queued, base, covers, tries, told>>

AgentWrites ==
  /\ ~undone /\ landed < Edits
  /\ landed' = landed + 1 /\ held' = held \union {landed + 1} /\ rev' = rev + 1
  /\ UNCHANGED <<undone>> /\ UNCHANGED Tab

Press ==
  /\ ~pressed /\ landed > 0
  /\ pressed' = TRUE /\ queued' = TRUE /\ base' = rev /\ covers' = Upto(landed)
  /\ UNCHANGED <<landed, held, rev, undone, tries, told>>

Lands ==
  /\ held' = held \ covers /\ undone' = TRUE /\ rev' = rev + 1 /\ queued' = FALSE
  /\ UNCHANGED <<landed, pressed, base, covers, tries, told>>

Reworks ==
  /\ tries' = tries + 1 /\ base' = rev /\ covers' = Upto(landed)
  /\ UNCHANGED <<landed, held, rev, undone, pressed, queued, told>>

SetAside ==
  /\ queued' = FALSE /\ told' = TRUE
  /\ UNCHANGED <<landed, held, rev, undone, pressed, base, covers, tries>>

Send ==
  /\ queued
  /\ IF base = rev THEN Lands ELSE IF tries < 3 THEN Reworks ELSE SetAside

Next == AgentWrites \/ Press \/ Send

Spec == Init /\ [][Next]_vars

\* A run marked undone holds none of its writes: the undo took back every edit of the run, the last one too.
WholeRun == undone => held = {}

\* An undo that did not land was set aside where the person can see it, and never landed in part.
ToldWhenSetAside == pressed /\ ~queued /\ ~undone => told /\ held = Upto(landed)

\* An undo is set aside only after the agent wrote again before each of 3 reworks.
SetAsideAfterThreeReworks == told => tries = 3

====
