---- MODULE RunRedo ----
\* An outside agent's run has landed and stopped. It wrote two layers: A, which the person may also change
\* later, and B, which only the run, its undo and its redo write. A value is "old" (before the run), "run",
\* or "mine" (the person's later edit); wa and wb say which edit wrote the layer last.
\* Undo and Redo each land as one person's edit: the owner's editor tab, or the agent's own
\* airdesign_undo_run under the deck lock. The tab's undo waits in its queue until the server holds it
\* (acked); a redo reads the last undo from the server, so it is read only once that undo is acked
\* (redoing in packages/live/src/run-turns.ts). Both build the edit the same way
\* (doom.undo over the run record, doom.redoRun over the last undo, in packages/doom/src/history), so one
\* action stands for either. Undo puts back the old value on each layer the run still holds and leaves a
\* layer someone changed since (ua says whether it wrote A). Redo lands only when every cell the undo wrote
\* still holds the undo's value; otherwise it names the layer and changes nothing. After a redo, the run
\* record starts at the redo (readRunRecord in apps/api/src/doom/doom-run-record.ts), so Undo works again.
\* A second tab offline reads a redo, queues it, and lands it later with its read revision; the fence
\* (movedUnderRunUndo in packages/doom/src/history/run-undo-fence.ts) refuses it if a layer it writes moved
\* since. A queued undo that meets a moved deck is reworked, which specs/run-undo-rework models.
EXTENDS Naturals

VARIABLES a, wa, b, wb, undone, ua, edited, said, rq, rat, ra, rb, r, acked

vars == <<a, wa, b, wb, undone, ua, edited, said, rq, rat, ra, rb, r, acked>>

TypeOK ==
  /\ a \in {"old", "run", "mine"} /\ wa \in {"run", "person", "undo", "redo"}
  /\ b \in {"old", "run"} /\ wb \in {"run", "undo", "redo"}
  /\ undone \in BOOLEAN /\ ua \in BOOLEAN /\ edited \in BOOLEAN
  /\ said \in {"none", "changed"}
  /\ rq \in {"none", "queued", "landed", "stale"}
  /\ rat \in 0..8 /\ ra \in 0..8 /\ rb \in 0..8 /\ r \in 0..8
  /\ acked \in BOOLEAN

Init ==
  /\ a = "run" /\ wa = "run" /\ b = "run" /\ wb = "run"
  /\ undone = FALSE /\ ua = FALSE /\ edited = FALSE /\ said = "none"
  /\ rq = "none" /\ rat = 0 /\ ra = 0 /\ rb = 0 /\ r = 0
  /\ acked = TRUE

Exact == wb = "undo" /\ (~ua \/ wa = "undo")

\* The person changes A once, at any time.
PersonEdits ==
  /\ ~edited /\ r < 8 /\ acked
  /\ edited' = TRUE /\ a' = "mine" /\ wa' = "person" /\ r' = r + 1 /\ ra' = r + 1
  /\ UNCHANGED <<b, wb, undone, ua, said, rq, rat, rb, acked>>

\* Undo of a run that is not undone. A layer someone changed since the run stays as they left it.
Undo ==
  /\ ~undone /\ r < 8
  /\ LET writesA == wa \in {"run", "redo"} IN
       /\ ua' = writesA
       /\ a' = IF writesA THEN "old" ELSE a
       /\ wa' = IF writesA THEN "undo" ELSE wa
       /\ ra' = IF writesA THEN r + 1 ELSE ra
  /\ b' = "old" /\ wb' = "undo" /\ rb' = r + 1 /\ r' = r + 1
  /\ undone' = TRUE /\ said' = "none" /\ acked' = FALSE
  /\ UNCHANGED <<edited, rq, rat>>

\* The server acknowledges the tab's undo.
AckUndo ==
  /\ ~acked
  /\ acked' = TRUE
  /\ UNCHANGED <<a, wa, b, wb, undone, ua, edited, said, rq, rat, ra, rb, r>>

RedoEffect ==
  /\ a' = IF ua THEN "run" ELSE a
  /\ wa' = IF ua THEN "redo" ELSE wa
  /\ ra' = IF ua THEN r + 1 ELSE ra
  /\ b' = "run" /\ wb' = "redo" /\ rb' = r + 1 /\ r' = r + 1
  /\ undone' = FALSE /\ said' = "none"

\* Redo of an undone run, when nothing the undo wrote changed since.
Redo ==
  /\ undone /\ acked /\ Exact /\ r < 8
  /\ RedoEffect
  /\ UNCHANGED <<ua, edited, rq, rat, acked>>

\* Redo asked when a layer the undo wrote changed since: it names the layer and changes nothing.
RedoRefused ==
  /\ undone /\ acked /\ ~Exact /\ said = "none"
  /\ said' = "changed"
  /\ UNCHANGED <<a, wa, b, wb, undone, ua, edited, rq, rat, ra, rb, r, acked>>

\* An offline tab reads an exact redo and queues it.
QueueRedo ==
  /\ undone /\ acked /\ Exact /\ rq = "none"
  /\ rq' = "queued" /\ rat' = r
  /\ UNCHANGED <<a, wa, b, wb, undone, ua, edited, said, ra, rb, r, acked>>

\* The queued redo reaches the server. It lands only if no layer it writes moved since it was read.
LandRedo ==
  /\ rq = "queued" /\ r < 8 /\ acked
  /\ IF rb > rat \/ (ua /\ ra > rat)
       THEN /\ rq' = "stale"
            /\ UNCHANGED <<a, wa, b, wb, undone, said, ra, rb, r>>
       ELSE /\ rq' = "landed"
            /\ RedoEffect
  /\ UNCHANGED <<ua, edited, rat, acked>>

Next == PersonEdits \/ Undo \/ AckUndo \/ Redo \/ RedoRefused \/ QueueRedo \/ LandRedo

Spec == Init /\ [][Next]_vars

\* The person's later edit is never overwritten by an undo or a redo, in any order.
MineStays == [][wa = "person" => a' = "mine" /\ wa' = "person"]_vars

\* An undone run shows none of its values on a layer only it wrote; a run that is not undone shows all of them.
UndoneShows == /\ undone => b = "old"
               /\ ~undone => b = "run"

\* A redo that landed brought back every value the undo took, exactly.
RedoExact == [][(wb' = "redo" /\ wb # "redo") => b' = "run" /\ (ua => a' = "run")]_vars

\* A refused redo changed nothing.
RefusedChangesNothing == [][said' = "changed" => UNCHANGED <<a, b, undone>>]_vars
\* A redo, or its refusal, reads only an undo the server holds.
ReadsAcked == [][(said' = "changed" /\ said # "changed") \/ (wb' = "redo" /\ wb # "redo") \/ (rq' = "queued" /\ rq # "queued") => acked]_vars
StaleChangesNothing == [][rq' = "stale" /\ rq = "queued" => UNCHANGED <<a, b, undone>>]_vars
====
