---- MODULE BlockUndo ----
VARIABLES root, cell, sibling, changed, detached, undo, edit, notice

vars == <<root, cell, sibling, changed, detached, undo, edit, notice>>

Init ==
  /\ root = TRUE /\ cell = TRUE /\ sibling = "live" /\ changed = FALSE
  /\ detached = FALSE /\ undo = "pending" /\ edit = "pending" /\ notice = FALSE

SyncUndo ==
  /\ undo = "pending"
  /\ IF changed
       THEN /\ undo' = "stale"
            /\ UNCHANGED <<root, cell, sibling>>
       ELSE /\ undo' = "discarded" /\ root' = FALSE /\ cell' = FALSE /\ sibling' = "absent"
  /\ UNCHANGED <<changed, detached, edit, notice>>

SyncCell ==
  /\ edit = "pending"
  /\ IF cell
       THEN /\ edit' = "saved" /\ changed' = TRUE /\ UNCHANGED notice
       ELSE /\ edit' = "refused" /\ notice' = TRUE /\ UNCHANGED changed
  /\ UNCHANGED <<root, cell, sibling, detached, undo>>

RenameCell ==
  /\ edit = "saved" /\ ~detached
  /\ detached' = TRUE
  /\ UNCHANGED <<root, cell, sibling, changed, undo, edit, notice>>

UndoLayers ==
  /\ undo = "stale" \/ (undo = "pending" /\ changed)
  /\ undo' = "per-layer" /\ sibling' = "removed"
  /\ UNCHANGED <<root, cell, changed, detached, edit, notice>>

Next == SyncUndo \/ SyncCell \/ RenameCell \/ UndoLayers
Spec == Init /\ [][Next]_vars

NoOrphans == (cell \/ sibling = "live") => root
EditRemains == edit = "saved" => root /\ cell /\ changed
RefusalIsVisible == edit = "refused" => notice
UndoRemovesUntouchedLayers ==
  /\ undo = "discarded" => ~root /\ ~cell /\ sibling = "absent"
  /\ undo = "per-layer" => sibling = "removed"
====
