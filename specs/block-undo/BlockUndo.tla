---- MODULE BlockUndo ----
\* A person inserted a block while an agent run was running, so the run's guarded set holds the block's layers
\* (guarded). A compact undo that discards the whole block also drops its ids from every run's guarded set
\* (discardInsertedBlocks in packages/doom/src/history/apply-edit.ts), so no run guards a node that is gone.
VARIABLES root, cell, sibling, changed, detached, undo, edit, notice, guarded

vars == <<root, cell, sibling, changed, detached, undo, edit, notice, guarded>>

Init ==
  /\ root = TRUE /\ cell = TRUE /\ sibling = "live" /\ changed = FALSE
  /\ detached = FALSE /\ undo = "pending" /\ edit = "pending" /\ notice = FALSE
  /\ guarded = TRUE

SyncUndo ==
  /\ undo = "pending"
  /\ IF changed
       THEN /\ undo' = "stale"
            /\ UNCHANGED <<root, cell, sibling, guarded>>
       ELSE /\ undo' = "discarded" /\ root' = FALSE /\ cell' = FALSE /\ sibling' = "absent" /\ guarded' = FALSE
  /\ UNCHANGED <<changed, detached, edit, notice>>

SyncCell ==
  /\ edit = "pending"
  /\ IF cell
       THEN /\ edit' = "saved" /\ changed' = TRUE /\ UNCHANGED notice
       ELSE /\ edit' = "refused" /\ notice' = TRUE /\ UNCHANGED changed
  /\ UNCHANGED <<root, cell, sibling, detached, undo, guarded>>

RenameCell ==
  /\ edit = "saved" /\ ~detached
  /\ detached' = TRUE
  /\ UNCHANGED <<root, cell, sibling, changed, undo, edit, notice, guarded>>

UndoLayers ==
  /\ undo = "stale" \/ (undo = "pending" /\ changed)
  /\ undo' = "per-layer" /\ sibling' = "removed"
  /\ UNCHANGED <<root, cell, changed, detached, edit, notice, guarded>>

Next == SyncUndo \/ SyncCell \/ RenameCell \/ UndoLayers
Spec == Init /\ [][Next]_vars

NoOrphans == (cell \/ sibling = "live") => root
EditRemains == edit = "saved" => root /\ cell /\ changed
RefusalIsVisible == edit = "refused" => notice
GuardsOnlyKeptLayers == guarded => (root /\ cell /\ sibling # "absent")
UndoRemovesUntouchedLayers ==
  /\ undo = "discarded" => ~root /\ ~cell /\ sibling = "absent"
  /\ undo = "per-layer" => sibling = "removed"
====
