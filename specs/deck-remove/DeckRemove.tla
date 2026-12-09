---- MODULE DeckRemove ----
EXTENDS Naturals
\* Block 1 is drawn from deck/card@1. A person deletes it, may undo the delete, and after seven days its layers
\* are removed for good. Agent R removes the name once no layer on the deck uses it: one edit writes null for every
\* version no layer on the deck names (define in packages/agent/src/operations/define.ts), and R may undo it. Tab P
\* places a copy of block 1 it saw, offline. Agent Q removes the name at the same time as R. Agent S saves the name again. The server keeps a version a layer on the
\* deck names (settleDefinitions in apply-edit.ts): a tab does not hold deleted layers, so they hold no version, and
\* a delete undone after its version went brings the block back with its layers as plain layers, never naming a gone version. It lands a new
\* block naming a version it no longer holds as plain layers (namingMissing in definition-rules.ts), and a saver picks one past every version the
\* deck ever stamped (versionsOf in packages/agent/src/deck-define.ts) and drops the versions no node names.
CONSTANTS Versions
VARIABLES b1, linked, defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone

vars == <<b1, linked, defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone>>

Max(S) == CHOOSE m \in S : \A n \in S : n <= m
Named == (IF b1 = "deck" /\ linked THEN {1} ELSE {}) \cup (IF placed \in Versions THEN {placed} ELSE {})

Init ==
  /\ b1 = "deck" /\ linked = TRUE /\ defs = {1} /\ stamped = {1} /\ placed = 0
  /\ r = "idle" /\ rDrop = {} /\ rGone = {} /\ rBefore = {} /\ rAfter = FALSE
  /\ p = "idle" /\ pv = 0 /\ s = "idle" /\ sV = 0 /\ q = "idle" /\ qDrop = {} /\ qGone = {}

Delete == b1 = "deck" /\ b1' = "deleted" /\ UNCHANGED <<linked, defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone>>
Restore == b1 = "deleted" /\ b1' = "deck" /\ linked' = (linked /\ 1 \in defs) /\ UNCHANGED <<defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone>>
Purge == b1 = "deleted" /\ q = "idle" /\ b1' = "gone" /\ UNCHANGED <<linked, defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone>>

RemoveR ==
  /\ r = "idle" /\ Named = {} /\ defs # {}
  /\ r' = "remove" /\ rDrop' = defs \ Named
  /\ UNCHANGED <<linked, b1, defs, stamped, placed, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone>>

SendRemove ==
  /\ r = "remove"
  /\ r' = "removed" /\ rBefore' = defs /\ rGone' = (rDrop \ Named) \cap defs
  /\ defs' = defs \ (rDrop \ Named)
  /\ UNCHANGED <<linked, b1, stamped, placed, rDrop, rAfter, p, pv, s, sV, q, qDrop, qGone>>

UndoR ==
  /\ r = "removed"
  /\ r' = "undone" /\ defs' = defs \cup rGone
  /\ UNCHANGED <<linked, b1, stamped, placed, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, q, qDrop, qGone>>

PlaceP ==
  /\ p = "idle" /\ b1 = "deck" /\ linked /\ q = "idle"
  /\ p' = "place" /\ pv' = 1
  /\ UNCHANGED <<linked, b1, defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, s, sV, q, qDrop, qGone>>

SendPlace ==
  /\ p = "place"
  /\ p' = "sent" /\ placed' = IF pv \in defs THEN pv ELSE 99
  /\ rAfter' = (r \in {"removed", "undone"} \/ rAfter)
  /\ UNCHANGED <<linked, b1, defs, stamped, r, rDrop, rGone, rBefore, pv, s, sV, q, qDrop, qGone>>

SaveS ==
  /\ s = "idle" /\ q = "idle" /\ b1 # "deck" /\ r \in {"removed", "undone"} /\ Max(stamped) + 1 \in Versions
  /\ s' = "saved" /\ sV' = Max(stamped) + 1
  /\ defs' = {Max(stamped) + 1}
  /\ stamped' = stamped \cup {Max(stamped) + 1}
  /\ placed' = IF placed \in Versions THEN Max(stamped) + 1 ELSE placed
  /\ rAfter' = TRUE
  /\ UNCHANGED <<linked, b1, r, rDrop, rGone, rBefore, p, pv, q, qDrop, qGone>>

RemoveQ ==
  /\ q = "idle" /\ Named = {} /\ defs # {} /\ r \in {"idle", "remove"} /\ p = "idle" /\ s = "idle"
  /\ q' = "remove" /\ qDrop' = defs \ Named
  /\ UNCHANGED <<linked, b1, defs, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, qGone>>

SendQ ==
  /\ q = "remove"
  /\ q' = "removed" /\ qGone' = (qDrop \ Named) \cap defs
  /\ defs' = defs \ (qDrop \ Named)
  /\ UNCHANGED <<linked, b1, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, qDrop>>

UndoQ ==
  /\ q = "removed"
  /\ q' = "undone" /\ defs' = defs \cup qGone
  /\ UNCHANGED <<linked, b1, stamped, placed, r, rDrop, rGone, rBefore, rAfter, p, pv, s, sV, qDrop, qGone>>

Next == Delete \/ Restore \/ Purge \/ RemoveR \/ SendRemove \/ UndoR \/ PlaceP \/ SendPlace \/ SaveS
  \/ RemoveQ \/ SendQ \/ UndoQ
Spec == Init /\ [][Next]_vars

NamedDefinitionHeld == placed \in Versions => placed \in defs
NoLinkToAGoneVersion == b1 = "deck" /\ linked => 1 \in defs
UnlinkedOnlyAfterRemoval == ~linked => (r # "idle" /\ 1 \in rDrop) \/ (q # "idle" /\ 1 \in qDrop)
NoPlaceLost == p = "sent" => placed # 0
NoVersionReused == s = "saved" => sV \notin rGone /\ sV # 1
RemovedFreesUnnamed == r = "removed" /\ ~rAfter /\ q = "idle" => rGone \cap defs = {} /\ rBefore \ rGone \subseteq defs
UndoRestoresExactly == r = "undone" /\ ~rAfter /\ q = "idle" => defs = rBefore
BothUndoneRestore == r = "undone" /\ q = "undone" /\ ~rAfter => defs = {1}
====
