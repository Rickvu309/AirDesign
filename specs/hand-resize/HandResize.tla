---- MODULE HandResize ----
EXTENDS Naturals
\* A block drawn fresh: its root's size z (0 as placed, 1 resized by hand) carries the mark zm, and a layer inside it
\* shows a fill f that the drawing gives for the data d and the size, Draw(d, z), unless its mark m holds a hand value.
\* A second layer g follows the size alone, Grid(z), so a data change leaves it as the resize drew it; a label prints
\* Print(d) unless a person typed it (99), which marks it (tm). The block stays linked to its data while linked holds.
\* A person's resize writes the size and its mark and, in the same step, redraws the block for its new size (refitBlocks
\* in packages/taste/src/refit-blocks.ts, run by land in packages/doom/src/history/land.ts): the unmarked fill takes the
\* new drawing, a marked one stays. A data change from another writer redraws the unmarked fill and label the same way.
\* An agent sets the fill by hand (7) and may undo its run. Each cell's last writer is kept (zBy, fBy, gBy, tBy, mBy); an
\* undo puts back a cell only while its own edit is still that cell's last writer, and a mark only with its field
\* (undo.ts). When the drawing it would put back is no longer all its own, the undo puts back the size and redraws the
\* block for today's data at that size instead (redrawnOver in packages/doom/src/history/undo.ts, redrawBlocks
\* in refit-blocks.ts), so it never leaves part of an old drawing that would unlink the block. An undo that takes a
\* typed label's mark off redraws the label from today's data. The person may undo the resize and the retype and redo
\* them, one step at a time from a single stack: the retype comes before the resize. The redraw's writes read the deck the person saw, not the resize's own landing (refitOver in land.ts), so the
\* save takes the resize with its redraw: saved holds whether it did.
\* Another tab sets a corner radius on the root (r), a field no mark holds, which unlinks the block (detachingWrites in
\* packages/doom/src/model/linked-block.ts), and may undo it, which links the block again (keepsLink in
\* packages/doom/src/history/undo-keeps-link.ts) unless a field inside was set by hand while it was unlinked: such a
\* write carries no mark (handWrites), so a redraw would erase it, and the block stays unlinked (Loose; changedSince in
\* undo-keeps-link.ts reads the value against what the layer held). While it is unlinked only the agent writes; its
\* fill then carries no mark. The other tab rounds the corners only before the data change and while the person has
\* nothing to undo.
VARIABLES d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved,
  t, tBy, l, linked, r, fd, wrote, stuck

vars == <<d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved,
  t, tBy, l, linked, r, fd, wrote, stuck>>

Hand == {7}
Typed == 99
Draw(dd, zz) == 10 + dd + 2 * zz
Grid(zz) == 30 + zz
Print(dd) == 20 + dd

Init ==
  /\ d = 0 /\ z = 0 /\ zm = FALSE /\ zBy = "draw" /\ f = Draw(0, 0) /\ m = FALSE /\ fBy = "draw" /\ mBy = "none"
  /\ g = Grid(0) /\ gBy = "draw"
  /\ a = "idle" /\ aZ = 0 /\ aZm = FALSE /\ aF = 0 /\ aFBy = "none"
  /\ run = "idle" /\ runF = 0 /\ runM = FALSE
  /\ saved = TRUE
  /\ t = Print(0) /\ tBy = "draw" /\ l = "idle"
  /\ linked = TRUE /\ r = FALSE /\ fd = 0 /\ wrote = FALSE /\ stuck = FALSE

Refit(zz) == IF m THEN f ELSE Draw(d, zz)

\* The label carries its mark exactly while it holds typed words.
tm == t = Typed

Unlinked == <<linked, r, fd, wrote, stuck>>

\* A fill written while the block was unlinked and no longer what it held when the block was unlinked.
Loose == wrote /\ f # fd

Resize ==
  /\ linked
  /\ a = "idle" /\ a' = "resized"
  /\ aZ' = z /\ aZm' = zm /\ aF' = f
  /\ z' = 1 /\ zm' = TRUE /\ zBy' = "A"
  /\ f' = Refit(1)
  /\ IF f' # f THEN fBy' = "A" /\ aFBy' = "A" ELSE UNCHANGED fBy /\ aFBy' = "none"
  /\ g' = Grid(1) /\ gBy' = "A"
  /\ saved' = TRUE
  /\ UNCHANGED <<d, m, mBy, run, runF, runM, t, tBy, l>> /\ UNCHANGED Unlinked

\* The undo's own drawing: every drawn cell the resize wrote is still the resize's, or is kept by a mark.
Own == (aFBy = "none" \/ fBy = "A" \/ m) /\ gBy = "A"

Undo ==
  /\ linked
  /\ a = "resized" /\ a' = "undone"
  /\ IF zBy = "A" THEN z' = aZ /\ zBy' = "undo A" /\ zm' = aZm ELSE UNCHANGED <<z, zBy, zm>>
  /\ IF Own
       THEN /\ IF aFBy = "A" /\ fBy = "A" THEN f' = aF /\ fBy' = "undo A" ELSE UNCHANGED <<f, fBy>>
            /\ g' = Grid(aZ) /\ gBy' = "undo A"
       ELSE /\ f' = IF m THEN f ELSE Draw(d, z')
            /\ IF f' # f THEN fBy' = "undo A" ELSE UNCHANGED fBy
            /\ g' = Grid(z') /\ gBy' = "undo A"
  /\ UNCHANGED <<d, m, mBy, aZ, aZm, aF, aFBy, run, runF, runM, saved, t, tBy, l>> /\ UNCHANGED Unlinked

Redo ==
  /\ linked
  /\ a = "undone" /\ l # "untyped" /\ a' = "redone"
  /\ IF zBy = "undo A" THEN z' = 1 /\ zBy' = "A" /\ zm' = TRUE ELSE UNCHANGED <<z, zBy, zm>>
  /\ IF fBy = "undo A" THEN f' = Refit(1) /\ fBy' = "A" ELSE UNCHANGED <<f, fBy>>
  /\ IF gBy = "undo A" THEN g' = Grid(z') /\ gBy' = "A" ELSE UNCHANGED <<g, gBy>>
  /\ UNCHANGED <<d, m, mBy, aZ, aZm, aF, aFBy, run, runF, runM, saved, t, tBy, l>> /\ UNCHANGED Unlinked

AgentSets ==
  /\ run = "idle" /\ run' = "set"
  /\ runF' = f /\ runM' = m
  /\ f' = 7 /\ m' = linked /\ fBy' = "agent" /\ mBy' = IF linked THEN "agent" ELSE mBy
  /\ wrote' = (wrote \/ ~linked)
  /\ UNCHANGED <<d, z, zm, zBy, g, gBy, a, aZ, aZm, aF, aFBy, saved, t, tBy, l, linked, r, fd, stuck>>

RunUndo ==
  /\ run = "set" /\ run' = "undone"
  /\ IF fBy = "agent" THEN f' = runF /\ fBy' = "run undo" ELSE UNCHANGED <<f, fBy>>
  /\ IF fBy = "agent" /\ mBy = "agent" THEN m' = runM /\ mBy' = "run undo" ELSE UNCHANGED <<m, mBy>>
  /\ wrote' = (wrote \/ (~linked /\ fBy = "agent"))
  /\ UNCHANGED <<d, z, zm, zBy, g, gBy, a, aZ, aZm, aF, aFBy, runF, runM, saved, t, tBy, l, linked, r, fd, stuck>>

DataChange ==
  /\ linked
  /\ d = 0 /\ d' = 1
  /\ f' = IF m THEN f ELSE Draw(1, z)
  /\ IF f' # f THEN fBy' = "draw" ELSE UNCHANGED fBy
  /\ t' = IF tm THEN t ELSE Print(1)
  /\ IF t' # t THEN tBy' = "draw" ELSE UNCHANGED tBy
  /\ UNCHANGED <<z, zm, zBy, m, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved, l>> /\ UNCHANGED Unlinked

Retype ==
  /\ linked
  /\ l = "idle" /\ a = "idle" /\ l' = "typed"
  /\ t' = Typed /\ tBy' = "A"
  /\ UNCHANGED <<d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved>>
  /\ UNCHANGED Unlinked

UndoRetype ==
  /\ linked
  /\ l = "typed" /\ a \in {"idle", "undone"} /\ l' = "untyped"
  /\ IF tBy = "A" THEN t' = Print(d) /\ tBy' = "undo A" ELSE UNCHANGED <<t, tBy>>
  /\ UNCHANGED <<d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved>>
  /\ UNCHANGED Unlinked

RedoRetype ==
  /\ linked
  /\ l = "untyped" /\ l' = "typed"
  /\ IF tBy = "undo A" THEN t' = Typed /\ tBy' = "A" ELSE UNCHANGED <<t, tBy>>
  /\ UNCHANGED <<d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved>>
  /\ UNCHANGED Unlinked

Detach ==
  /\ linked /\ a = "idle" /\ l = "idle" /\ d = 0
  /\ r' = TRUE /\ linked' = FALSE /\ fd' = f /\ wrote' = FALSE
  /\ UNCHANGED <<d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved, t, tBy, l, stuck>>

UndoDetach ==
  /\ r
  /\ r' = FALSE /\ linked' = ~Loose /\ stuck' = Loose
  /\ IF Loose THEN UNCHANGED <<fd, wrote>> ELSE fd' = 0 /\ wrote' = FALSE
  /\ UNCHANGED <<d, z, zm, zBy, f, m, fBy, mBy, g, gBy, a, aZ, aZm, aF, aFBy, run, runF, runM, saved, t, tBy, l>>

Next == Resize \/ Undo \/ Redo \/ AgentSets \/ RunUndo \/ DataChange \/ Retype \/ UndoRetype \/ RedoRetype
  \/ Detach \/ UndoDetach

Spec == Init /\ [][Next]_vars

TypeOK == z \in {0, 1} /\ zm \in BOOLEAN /\ m \in BOOLEAN /\ saved \in BOOLEAN /\ linked \in BOOLEAN /\ r \in BOOLEAN
  /\ wrote \in BOOLEAN /\ stuck \in BOOLEAN

\* The server takes every resize the person makes, its redraw with it.
SaveTakesResize == saved

\* The root's size is marked exactly while the person's size holds.
SizeMarkAgrees == zm <=> z = 1

\* A linked block's fill holds a value set by hand exactly when it carries its mark.
FillMarkAgrees == linked => (m <=> f \in Hand)

\* The block is linked exactly while no field that unlinks it holds and the undo of that field did not find a value
\* set by hand while it was unlinked: a resize, its undo and redo, a typed label and a data change all keep the link.
LinkKept == linked <=> ~r /\ ~stuck

\* A linked block's label prints its data unless a person typed it, and then its mark says so (stale-number).
NumbersFollowData == linked => tm \/ t = Print(d)

\* The layer that follows the size alone is drawn for the size the block has.
GridFollowsSize == linked => g = Grid(z)

\* Undo of a resize puts back the size and its mark; each drawn cell goes back while the resize still wrote all of
\* the drawing, and is drawn again for today's data at the size put back otherwise. A mark never changes.
UndoPutsBlockBack ==
  [][(a = "resized" /\ a' = "undone")
     => /\ IF zBy = "A" THEN z' = aZ /\ zm' = aZm ELSE z' = z /\ zm' = zm
        /\ IF Own
             THEN IF aFBy = "A" /\ fBy = "A" THEN f' = aF ELSE f' = f
             ELSE f' = Refit(z')
        /\ m' = m]_vars
====
