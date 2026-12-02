---- MODULE BlockUndo ----
VARIABLES root, cell, sibling, changed, undo, edit, notice

vars == <<root, cell, sibling, changed, undo, edit, notice>>

Init ==
  /\ root = TRUE /\ cell = TRUE /\ sibling = "live" /\ changed = FALSE
  /\ undo = "pending" /\ edit = "pending" /\ notice = FALSE

SyncUndo ==
  /\ undo = "pending"
  /\ IF changed
       THEN /\ undo' = "stale"
            /\ UNCHANGED <<root, cell, sibling>>
       ELSE /\ undo' = "discarded" /\ root' = FALSE /\ cell' = FALSE /\ sibling' = "absent"
  /\ UNCHANGED <<changed, edit, notice>>

SyncCell ==
  /\ edit = "pending"
  /\ IF cell
       THEN /\ edit' = "saved" /\ changed' = TRUE /\ UNCHANGED notice
       ELSE /\ edit' = "refused" /\ notice' = TRUE /\ UNCHANGED changed
  /\ UNCHANGED <<root, cell, sibling, undo>>

UndoLayers ==
  /\ undo = "stale"
  /\ undo' = "per-layer" /\ sibling' = "removed"
  /\ UNCHANGED <<root, cell, changed, edit, notice>>

Next == SyncUndo \/ SyncCell \/ UndoLayers
Spec == Init /\ [][Next]_vars

NoOrphans == (cell \/ sibling = "live") => root
EditRemains == edit = "saved" => root /\ cell /\ changed
RefusalIsVisible == edit = "refused" => notice
UndoRemovesUntouchedLayers ==
  /\ undo = "discarded" => ~root /\ ~cell /\ sibling = "absent"
  /\ undo = "per-layer" => sibling = "removed"
====
