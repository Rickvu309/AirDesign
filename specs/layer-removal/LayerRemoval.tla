---- MODULE LayerRemoval ----
\* The hourly removal of deleted layers no undo can reach (deck.remove_deleted_layers_any_age in
\* apps/api/src/platform/migrations/0049-lock-decks-for-layer-removal.ts) racing a person's undo that brings a
\* deleted layer back (editDoom in apps/api/src/doom/doom-deck.ts).
\* The slide holds frame F and F holds card K. fP and kP are F's and K's parents: "S" the slide, "F" the frame,
\* "none" while deleted. fS and kS name the edit that wrote each last; edits are numbered from 1 in the order they
\* land and 0 is the file. rowF and rowK say whether each layer's row is still stored.
\* The clock: every edit up to old landed more than 7 days ago and every later one is younger. Time only moves on,
\* so a tick makes a longer prefix of the edits old.
\* Before the first press the person deletes K, F or K and then F, each a step. Once F is deleted K does not show,
\* so the person cannot delete it. Another tab lands one edit on some other layer, at any time.
\* A press takes the top step, newest first, and queues the edit that puts the layer back: K into F, F onto the
\* slide. The device decides undo reach on its own clock, which may be wrong, so the model lets the person press a
\* step of any age; only the server keeps the rows safe.
\* The server lands the queued edit in two parts. The read (partSql) reads the deck's rev and removals and the
\* rows the edit brings back. A layer, or the frame K goes back into, that has no row refuses the edit (`missing`).
\* The write (updateSql) lands it only while the deck's rev and removals are still what the read saw; otherwise
\* it reads again. A landing writes only the row of the layer it brings back, so a frame landed on a read that
\* removal overtook comes back without the rows of the layers inside it.
\* The removal takes each deleted layer whose delete is old with every layer still inside it, unless a row in that
\* tree carries an edit younger than 7 days, and adds one to the deck's removals.
\* Out of scope: an edit that names a layer without writing it (the removal keeps such a tree too), connector
\* ends, redo, and agent runs, whose undo the run record refuses after 7 days (doom-runs).
EXTENDS Integers

VARIABLES fP, kP, fS, kS, rowF, rowK, removals, n, old, top, below, q, stale, told, others

vars == <<fP, kP, fS, kS, rowF, rowK, removals, n, old, top, below, q, stale, told, others>>

TypeOK ==
  /\ fP \in {"S", "none"} /\ kP \in {"F", "none"}
  /\ fS \in 0..6 /\ kS \in 0..6
  /\ rowF \in BOOLEAN /\ rowK \in BOOLEAN
  /\ removals \in 0..2
  /\ n \in 0..6 /\ old \in 0..6
  /\ top \in {"none", "F", "K"} /\ below \in {"none", "K"}
  /\ q \in {"none", "queued", "read"} /\ stale \in BOOLEAN
  /\ told \in {"none", "undone", "refused"}
  /\ others \in 0..1

Init ==
  /\ fP = "S" /\ kP = "F" /\ fS = 0 /\ kS = 0
  /\ rowF = TRUE /\ rowK = TRUE /\ removals = 0
  /\ n = 0 /\ old = 0
  /\ top = "none" /\ below = "none"
  /\ q = "none" /\ stale = FALSE /\ told = "none" /\ others = 0

Pressed == told # "none" \/ q # "none"

DeleteK ==
  /\ ~Pressed /\ top = "none" /\ fP = "S" /\ kP = "F"
  /\ kP' = "none" /\ kS' = n + 1 /\ n' = n + 1 /\ top' = "K"
  /\ UNCHANGED <<fP, fS, rowF, rowK, removals, old, below, q, stale, told, others>>

DeleteF ==
  /\ ~Pressed /\ fP = "S" /\ top \in {"none", "K"}
  /\ fP' = "none" /\ fS' = n + 1 /\ n' = n + 1 /\ top' = "F" /\ below' = top
  /\ UNCHANGED <<kP, kS, rowF, rowK, removals, old, q, stale, told, others>>

\* An edit or a removal that lands between the read and the write moves the rev or the removals the read saw.
Moves == stale' = (stale \/ q = "read")

OtherEdit ==
  /\ others = 0 /\ others' = 1 /\ n' = n + 1 /\ Moves
  /\ UNCHANGED <<fP, kP, fS, kS, rowF, rowK, removals, old, top, below, q, told>>

Tick ==
  /\ old < n /\ old' \in (old + 1)..n
  /\ UNCHANGED <<fP, kP, fS, kS, rowF, rowK, removals, n, top, below, q, stale, told, others>>

Stamp(l) == IF l = "F" THEN fS ELSE kS

\* One run of the removal takes every deleted layer it may: deleted F with K while K is inside it, and deleted K.
TakesF == rowF /\ fP = "none" /\ fS <= old /\ (kP = "F" => kS <= old)
TakesK == rowK /\ ((kP = "none" /\ kS <= old) \/ (kP = "F" /\ TakesF))

Remove ==
  /\ TakesF \/ TakesK
  /\ rowF' = (rowF /\ ~TakesF) /\ rowK' = (rowK /\ ~TakesK) /\ removals' = removals + 1 /\ Moves
  /\ UNCHANGED <<fP, kP, fS, kS, n, old, top, below, q, told, others>>

Press ==
  /\ q = "none" /\ top # "none"
  /\ q' = "queued" /\ told' = "none"
  /\ UNCHANGED <<fP, kP, fS, kS, rowF, rowK, removals, n, old, top, below, stale, others>>

\* The rows the edit that puts the top step's layer back needs: the layer, and for K the frame it goes into.
Stored == rowF /\ (top = "K" => rowK)
Pop == top' = below /\ below' = "none"

Read ==
  /\ q = "queued"
  /\ IF Stored
       THEN q' = "read" /\ stale' = FALSE /\ UNCHANGED <<told, top, below>>
       ELSE q' = "none" /\ told' = "refused" /\ Pop /\ UNCHANGED <<stale>>
  /\ UNCHANGED <<fP, kP, fS, kS, rowF, rowK, removals, n, old, others>>

Write ==
  /\ q = "read"
  /\ IF ~stale
       THEN /\ q' = "none" /\ told' = "undone" /\ Pop
            /\ n' = n + 1
            /\ fP' = IF top = "F" THEN "S" ELSE fP
            /\ fS' = IF top = "F" THEN n + 1 ELSE fS
            /\ kP' = IF top = "K" THEN "F" ELSE kP
            /\ kS' = IF top = "K" THEN n + 1 ELSE kS
            /\ rowF' = (rowF \/ top = "F") /\ rowK' = (rowK \/ top = "K")
       ELSE q' = "queued" /\ UNCHANGED <<fP, kP, fS, kS, rowF, rowK, n, top, below, told>>
  /\ stale' = FALSE
  /\ UNCHANGED <<removals, old, others>>

Next == DeleteK \/ DeleteF \/ OtherEdit \/ Tick \/ Remove \/ Press \/ Read \/ Write

Spec == Init /\ [][Next]_vars

\* No layer shows without its row, and a stored frame keeps the row of every layer inside it: an undo never brings
\* back a frame whose layers removal took.
NeverHollow ==
  /\ fP = "S" => rowF
  /\ (kP = "F" /\ fP = "S") => rowK
  /\ (kP = "F" /\ rowF) => rowK

\* Removal takes only a layer whose delete is older than 7 days, so an undo refused for a missing row is the undo of
\* a step older than that.
OnlyOldUndoIsRefused == [][(told' = "refused" /\ told = "none") => Stamp(top) <= old]_vars

====
