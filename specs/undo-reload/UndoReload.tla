---- MODULE UndoReload ----
\* A person renames a layer and presses undo while the rename may still wait, the page may reload, and another tab
\* renames the same layer once at any time (`keptPress` and `pressFrom` in packages/live/src/turn-replay.ts, the saved
\* row in packages/live/src/doom-storage.ts, `connected` and `drain` in packages/live/src/doom-deck.ts, `onStandingOnly`
\* in packages/doom/src/history/undo.ts). The saved queue keeps each waiting edit, and an undo's row keeps its press.
\* The page that reads it back knows the undo again: while the renamed step still waits it rebuilds that step, so when
\* the step lands it works the undo out from what the server held just before, as the page that pressed it would;
\* once the step has landed it works the undo out from the server on its first send, leaving a name another writer
\* set since the press.
\* name is the layer's name on the server: 0 the file's, 1 the person's, 2 the other tab's. by is its last writer:
\* 0 the file, 1 the rename, 2 the other tab, 3 the undo. held is the name the server held just before the rename
\* landed, 3 until it lands. queue holds the person's edits not sent, oldest first: 1 the rename, 2 the undo. undoTo
\* is the name the waiting undo writes. knows is what the page knows of it: "step" (the undone step, from memory or
\* rebuilt), "press" (only the press) or "none". since says the other tab's rename was on the server when the person
\* pressed undo, and late that it landed after the person's rename. told says the person was told of a refusal.
\* Out of scope: run undo, redo, a crash that loses the last write to the device, and a reload between the rename
\* landing and the undo being worked out again in the same drain (`doom-undo-reload.test.ts`).
EXTENDS Naturals, Sequences

VARIABLES name, by, held, queue, undoTo, knows, since, late, pressed, reloads, other, told

vars == <<name, by, held, queue, undoTo, knows, since, late, pressed, reloads, other, told>>

TypeOK ==
  /\ name \in 0..2 /\ by \in 0..3 /\ held \in 0..3 /\ Len(queue) <= 2 /\ undoTo \in 0..2
  /\ knows \in {"step", "press", "none"} /\ {since, late, pressed, other, told} \subseteq BOOLEAN /\ reloads \in 0..1

Init ==
  /\ name = 0 /\ by = 0 /\ held = 3 /\ queue = <<1>> /\ undoTo = 0 /\ knows = "none" /\ since = FALSE
  /\ late = FALSE /\ pressed = FALSE /\ reloads = 0 /\ other = FALSE /\ told = FALSE

Waits(e) == e \in {queue[i] : i \in DOMAIN queue}

\* Pressed while the rename waits, the undo writes the name the tab showed before it; pressed after the rename landed,
\* the name the server held before it. With the rename no longer the name's last writer there is nothing to undo, and
\* a page that reloaded has no history to undo.
Undo ==
  /\ ~pressed /\ reloads = 0 /\ (Waits(1) \/ by = 1)
  /\ pressed' = TRUE /\ queue' = Append(queue, 2) /\ knows' = "step" /\ since' = other
  /\ undoTo' = IF Waits(1) THEN 0 ELSE held
  /\ UNCHANGED <<name, by, held, late, reloads, other, told>>

OtherRenames ==
  /\ ~other /\ other' = TRUE /\ name' = 2 /\ by' = 2 /\ late' = (held # 3)
  /\ UNCHANGED <<held, queue, undoTo, knows, since, pressed, reloads, told>>

\* The page reloads and reads the saved queue back.
Reload ==
  /\ reloads = 0 /\ reloads' = 1
  /\ knows' = IF ~Waits(2) THEN "none" ELSE IF Waits(1) THEN "step" ELSE "press"
  /\ UNCHANGED <<name, by, held, queue, undoTo, since, late, pressed, other, told>>

\* The rename lands; a waiting undo the page knows the step of is worked out again from what the server held.
SendRename ==
  /\ queue # <<>> /\ Head(queue) = 1
  /\ held' = name /\ name' = 1 /\ by' = 1 /\ queue' = Tail(queue)
  /\ undoTo' = IF Waits(2) /\ knows = "step" THEN name ELSE undoTo
  /\ UNCHANGED <<knows, since, late, pressed, reloads, other, told>>

\* The undo is sent. Known by its step, it writes only while the rename is the last writer. Known by its press, it
\* leaves a name another writer set since the press. Not known, it is a plain edit on the rename's base.
SendUndo ==
  /\ queue # <<>> /\ Head(queue) = 2 /\ queue' = Tail(queue)
  /\ CASE knows = "step" ->
            IF by = 1 THEN name' = undoTo /\ by' = 3 /\ UNCHANGED told ELSE UNCHANGED <<name, by, told>>
       [] knows = "press" ->
            IF by = 2 /\ ~since THEN UNCHANGED <<name, by, told>> ELSE name' = undoTo /\ by' = 3 /\ UNCHANGED told
       [] OTHER -> IF by = 1 THEN name' = undoTo /\ by' = 3 /\ UNCHANGED told ELSE told' = TRUE /\ UNCHANGED <<name, by>>
  /\ UNCHANGED <<held, undoTo, knows, since, late, pressed, reloads, other>>

Next == Undo \/ OtherRenames \/ Reload \/ SendRename \/ SendUndo

Spec == Init /\ [][Next]_vars

Settled == queue = <<>>

\* Once both have landed, the undo has put back what the server held just before the rename, unless another tab
\* renamed the layer after the rename landed, and then that name stays. Nobody is told of a refusal.
UndoPutsServerBack == Settled /\ pressed => name = (IF late THEN 2 ELSE IF held = 2 THEN 2 ELSE 0) /\ ~told

====
