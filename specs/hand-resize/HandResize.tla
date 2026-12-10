---- MODULE HandResize ----
EXTENDS Naturals
\* A block drawn fresh: its root's size z (0 as placed, 1 resized by hand) carries the mark zm, and a layer inside it
\* shows a fill f that the drawing gives for the data d and the size, Draw(d, z), unless its mark m holds a hand value.
\* A person's resize writes the size and its mark and, in the same step, redraws the block for its new size (refitBlocks
\* in packages/taste/src/refit-blocks.ts, run by land in packages/doom/src/history/land.ts): the unmarked fill takes the
\* new drawing, a marked one stays. A data change from another writer redraws the unmarked fill the same way. An agent
\* sets the fill by hand (7) and may undo its run. Each cell's last writer is kept (zBy, fBy, mBy); an undo puts back a
\* cell only while its own edit is still that cell's last writer, and a mark only with its field (undo.ts). The person
\* may undo the resize and redo it. The redraw's writes read the deck the person saw, not the resize's own landing
\* (refitOver in land.ts), so the save takes the resize with its redraw: saved holds whether it did.
VARIABLES d, z, zm, zBy, f, m, fBy, mBy, a, aZ, aZm, aF, aFBy, run, runF, runM, data, saved

vars == <<d, z, zm, zBy, f, m, fBy, mBy, a, aZ, aZm, aF, aFBy, run, runF, runM, data, saved>>

Hand == {7}
Draw(dd, zz) == 10 + dd + 2 * zz

Init ==
  /\ d = 0 /\ z = 0 /\ zm = FALSE /\ zBy = "draw" /\ f = Draw(0, 0) /\ m = FALSE /\ fBy = "draw" /\ mBy = "none"
  /\ a = "idle" /\ aZ = 0 /\ aZm = FALSE /\ aF = 0 /\ aFBy = "none"
  /\ run = "idle" /\ runF = 0 /\ runM = FALSE
  /\ data = 0
  /\ saved = TRUE

Refit(zz) == IF m THEN f ELSE Draw(d, zz)

Resize ==
  /\ a = "idle" /\ a' = "resized"
  /\ aZ' = z /\ aZm' = zm /\ aF' = f
  /\ z' = 1 /\ zm' = TRUE /\ zBy' = "A"
  /\ f' = Refit(1)
  /\ IF f' # f THEN fBy' = "A" /\ aFBy' = "A" ELSE UNCHANGED fBy /\ aFBy' = "none"
  /\ saved' = TRUE
  /\ UNCHANGED <<d, m, mBy, run, runF, runM, data>>

Undo ==
  /\ a = "resized" /\ a' = "undone"
  /\ IF zBy = "A" THEN z' = aZ /\ zBy' = "undo A" /\ zm' = aZm ELSE UNCHANGED <<z, zBy, zm>>
  /\ IF aFBy = "A" /\ fBy = "A" THEN f' = aF /\ fBy' = "undo A" ELSE UNCHANGED <<f, fBy>>
  /\ UNCHANGED <<d, m, mBy, aZ, aZm, aF, aFBy, run, runF, runM, data, saved>>

Redo ==
  /\ a = "undone" /\ a' = "redone"
  /\ IF zBy = "undo A" THEN z' = 1 /\ zBy' = "A" /\ zm' = TRUE ELSE UNCHANGED <<z, zBy, zm>>
  /\ IF fBy = "undo A" THEN f' = Refit(1) /\ fBy' = "A" ELSE UNCHANGED <<f, fBy>>
  /\ UNCHANGED <<d, m, mBy, aZ, aZm, aF, aFBy, run, runF, runM, data, saved>>

AgentSets ==
  /\ run = "idle" /\ run' = "set"
  /\ runF' = f /\ runM' = m
  /\ f' = 7 /\ m' = TRUE /\ fBy' = "agent" /\ mBy' = "agent"
  /\ UNCHANGED <<d, z, zm, zBy, a, aZ, aZm, aF, aFBy, data, saved>>

RunUndo ==
  /\ run = "set" /\ run' = "undone"
  /\ IF fBy = "agent" THEN f' = runF /\ fBy' = "run undo" ELSE UNCHANGED <<f, fBy>>
  /\ IF fBy = "agent" /\ mBy = "agent" THEN m' = runM /\ mBy' = "run undo" ELSE UNCHANGED <<m, mBy>>
  /\ UNCHANGED <<d, z, zm, zBy, a, aZ, aZm, aF, aFBy, runF, runM, data, saved>>

DataChange ==
  /\ data = 0 /\ data' = 1 /\ d' = 1
  /\ f' = IF m THEN f ELSE Draw(1, z)
  /\ IF f' # f THEN fBy' = "draw" ELSE UNCHANGED fBy
  /\ UNCHANGED <<z, zm, zBy, m, mBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved>>

Next == Resize \/ Undo \/ Redo \/ AgentSets \/ RunUndo \/ DataChange

Spec == Init /\ [][Next]_vars

TypeOK == z \in {0, 1} /\ zm \in BOOLEAN /\ m \in BOOLEAN /\ saved \in BOOLEAN

\* The server takes every resize the person makes, its redraw with it.
SaveTakesResize == saved

\* The root's size is marked exactly while the person's size holds.
SizeMarkAgrees == zm <=> z = 1

\* A fill holds a value set by hand exactly when it carries its mark.
FillMarkAgrees == m <=> f \in Hand

\* Undo of a resize puts back each cell the resize wrote that no one wrote since, size and mark together, and leaves
\* every other cell as it is.
UndoPutsBlockBack ==
  [][(a = "resized" /\ a' = "undone")
     => /\ IF zBy = "A" THEN z' = aZ /\ zm' = aZm ELSE z' = z /\ zm' = zm
        /\ IF aFBy = "A" /\ fBy = "A" THEN f' = aF ELSE f' = f
        /\ m' = m]_vars
====
