---- MODULE RunUndoRework ----
\* A person presses Undo on an agent's run while the agent may still write and another run writes beside it, and
\* the tab sends the undo later (`undoRun` and `drain` in packages/live/src/doom-deck.ts, `runUndoReworker` in
\* packages/live/src/run-undo-rework.ts, `onStanding` in packages/live/src/turn-replay.ts). Each edit of the run
\* writes a layer of its own. The tab catches up before the press, so the undo takes back every edit landed by then
\* whose write the server still holds, and it carries the revision it read (`readBase`). The server lands it unless
\* the run wrote again or anything the undo touches changed after that revision: a layer it writes or a layer of a
\* block it links again (`movedUnderRunUndo` in packages/doom/src/history/run-undo-fence.ts). Writes elsewhere in the
\* deck do not stop it. A refused run undo is
\* worked out again in place on what the server holds then, and sent again, at most 3 times. The 4th refusal sets it
\* aside with a notice.
\* landed counts the run's edits on the server, held is the set of those whose write the server still holds and gone
\* the set whose layer the other run wrote over. rev is the server's revision and touchedAt the revision of the last
\* write over what the undo takes back. others counts the other run's writes, which land on the first layer only while
\* the run's second edit still holds its own, so the undo always has something to take back. pressed is TRUE once the person pressed
\* Undo, queued while the undo waits to be sent, base the revision it read and covers the edits it takes back. tries
\* counts its reworks and told is TRUE once the person was told it was set aside. undone is TRUE once it landed:
\* that ends the run (landEdit in packages/doom/src/history/apply-edit.ts), so a write the agent sends after it is
\* refused, and fenced is TRUE once one was. over is TRUE if an undo landed over a newer write on what it touched, wrong if
\* the server refused it when nothing it touched had changed.
\* Out of scope: other tabs' writes inside a block the undo links again (`packages/live/src/doom-run-undo-rework.test.ts`),
\* the person's own edits queued behind the undo, a reload (the rework needs the press, which a reload loses, so the
\* undo is set aside), and redo.
EXTENDS Naturals

CONSTANTS Edits, Others

VARIABLES landed, held, gone, rev, touchedAt, others, undone, pressed, queued, base, covers, tries, told, over, wrong, fenced

vars == <<landed, held, gone, rev, touchedAt, others, undone, pressed, queued, base, covers, tries, told, over, wrong, fenced>>

Revs == 0..(Edits + Others + 1)

TypeOK ==
  /\ landed \in 0..Edits /\ held \subseteq 1..Edits /\ gone \subseteq 1..Edits /\ rev \in Revs
  /\ touchedAt \in Revs /\ others \in 0..Others /\ base \in Revs /\ covers \subseteq 1..Edits /\ tries \in 0..3
  /\ {undone, pressed, queued, told, over, wrong, fenced} \subseteq BOOLEAN

Init ==
  /\ landed = 0 /\ held = {} /\ gone = {} /\ rev = 0 /\ touchedAt = 0 /\ others = 0 /\ undone = FALSE
  /\ pressed = FALSE /\ queued = FALSE /\ base = 0 /\ covers = {} /\ tries = 0 /\ told = FALSE /\ over = FALSE
  /\ wrong = FALSE /\ fenced = FALSE

Upto(k) == {i \in 1..Edits : i <= k}

Tab == <<pressed, queued, base, covers, tries, told, over, wrong, fenced>>

AgentWrites ==
  /\ ~undone /\ landed < Edits
  /\ landed' = landed + 1 /\ held' = held \union {landed + 1} /\ rev' = rev + 1 /\ touchedAt' = rev + 1
  /\ UNCHANGED <<gone, others, undone>> /\ UNCHANGED Tab

AgentWritesLate ==
  /\ undone /\ landed < Edits /\ ~fenced
  /\ fenced' = TRUE
  /\ UNCHANGED <<landed, held, gone, rev, touchedAt, others, undone, pressed, queued, base, covers, tries, told, over, wrong>>

OtherElsewhere ==
  /\ others < Others
  /\ others' = others + 1 /\ rev' = rev + 1
  /\ UNCHANGED <<landed, held, gone, touchedAt, undone>> /\ UNCHANGED Tab

OtherTouches ==
  /\ others < Others /\ 2 \in held /\ ~undone
  /\ others' = others + 1 /\ rev' = rev + 1 /\ touchedAt' = IF 1 \in held THEN rev + 1 ELSE touchedAt
  /\ held' = held \ {1} /\ gone' = gone \union {1}
  /\ UNCHANGED <<landed, undone>> /\ UNCHANGED Tab

Press ==
  /\ ~pressed /\ landed > 0
  /\ pressed' = TRUE /\ queued' = TRUE /\ base' = rev /\ covers' = held
  /\ UNCHANGED <<landed, held, gone, rev, touchedAt, others, undone, tries, told, over, wrong, fenced>>

Lands ==
  /\ held' = held \ covers /\ undone' = TRUE /\ rev' = rev + 1 /\ touchedAt' = rev + 1 /\ queued' = FALSE
  /\ over' = (over \/ touchedAt > base)
  /\ UNCHANGED <<landed, gone, others, pressed, base, covers, tries, told, wrong, fenced>>

Reworks ==
  /\ tries' = tries + 1 /\ base' = rev /\ covers' = held /\ wrong' = (wrong \/ touchedAt <= base)
  /\ UNCHANGED <<landed, held, gone, rev, touchedAt, others, undone, pressed, queued, told, over, fenced>>

SetAside ==
  /\ queued' = FALSE /\ told' = TRUE /\ wrong' = (wrong \/ touchedAt <= base)
  /\ UNCHANGED <<landed, held, gone, rev, touchedAt, others, undone, pressed, base, covers, tries, over, fenced>>

Moved == touchedAt > base

Send ==
  /\ queued
  /\ IF ~Moved THEN Lands ELSE IF tries < 3 THEN Reworks ELSE SetAside

Next == AgentWrites \/ AgentWritesLate \/ OtherElsewhere \/ OtherTouches \/ Press \/ Send

Spec == Init /\ [][Next]_vars

\* A run marked undone holds none of its writes: the undo took back every edit of the run, the last one too.
WholeRun == undone => held = {}

\* An undone run is over: the agent's next write in it lands nothing. Harm: an agent writes on in a run the person
\* took back.
UndoneRunIsOver == [][undone => undone' /\ landed' = landed]_vars

\* An undo never lands over a write made after it was worked out on anything it touches.
NeverOverNewer == ~over

\* A write elsewhere in the deck never makes the server refuse the undo.
RefusedOnlyWhenTouched == ~wrong

\* An undo that did not land was set aside where the person can see it, and never landed in part.
ToldWhenSetAside == pressed /\ ~queued /\ ~undone => told /\ held = Upto(landed) \ gone

\* An undo is set aside only after what it touched changed again before each of 3 reworks.
SetAsideAfterThreeReworks == told => tries = 3

====
