---- MODULE StoredCopy ----
\* Two tabs of one browser keep one copy of a deck on the device (writeFoldRows in packages/live/src/fold-rows.ts).
\* log is the edits the server holds, in order. An agent's edit "x" writes layer X. The person's one edit "y", made in
\* tab B before the first step, writes layer Y. a and b are the revision each tab shows. A tab catches up by any number
\* of edits at once and then saves; wa and wb are that save's revision until the device commits it, 0 for none.
\* The copy is rev, the head's revision, and x and y, the edit each layer's row was last written for. A save commits
\* whole or not at all, because it is one IndexedDB transaction: it reads the head, leaves a copy that is newer, and
\* otherwise writes only the rows the edits after the copy's revision changed.
\* row says the device still holds the person's edit as unsent. The save that shows the edit landed also takes it off
\* the device (settled in packages/live/src/doom-queue.ts), in the same transaction.
\* A tab may freeze or close at any point: it takes no more steps, or it reloads and opens from the copy (Reopen), and
\* a save it had not committed is gone.
\* Out of scope: a copy whose rows do not add up to a revision, which is written whole as before, a tab that opens the
\* deck from the server, an app version that writes an older copy over a newer one, and two tabs whose layers are saved
\* in another key order (packages/live/src/fold-rows-tabs.test.ts).
EXTENDS Integers, Sequences

VARIABLES log, a, b, wa, wb, row, rev, x, y

vars == <<log, a, b, wa, wb, row, rev, x, y>>

Edits == 3

Last(kind, upto) ==
  LET at == {i \in 1..upto : log[i] = kind}
  IN IF at = {} THEN 0 ELSE CHOOSE i \in at : \A j \in at : j <= i

Landed(upto) == Last("y", upto) > 0

TypeOK ==
  /\ log \in Seq({"x", "y"}) /\ Len(log) <= Edits
  /\ a \in 0..Edits /\ b \in 0..Edits /\ wa \in 0..Edits /\ wb \in 0..Edits
  /\ row \in BOOLEAN
  /\ rev \in 0..Edits /\ x \in 0..Edits /\ y \in 0..Edits

Init ==
  /\ log = <<>> /\ a = 0 /\ b = 0 /\ wa = 0 /\ wb = 0
  /\ row = TRUE /\ rev = 0 /\ x = 0 /\ y = 0

AgentLands ==
  /\ Len(log) < Edits
  /\ log' = Append(log, "x")
  /\ UNCHANGED <<a, b, wa, wb, row, rev, x, y>>

PersonLands ==
  /\ ~Landed(Len(log)) /\ Len(log) < Edits
  /\ log' = Append(log, "y")
  /\ UNCHANGED <<a, b, wa, wb, row, rev, x, y>>

CatchUpA ==
  /\ wa = 0
  /\ \E next \in (a + 1)..Len(log) : a' = next /\ wa' = next
  /\ UNCHANGED <<log, b, wb, row, rev, x, y>>

CatchUpB ==
  /\ wb = 0
  /\ \E next \in (b + 1)..Len(log) : b' = next /\ wb' = next
  /\ UNCHANGED <<log, a, wa, row, rev, x, y>>

Store(saved) ==
  IF rev >= saved THEN UNCHANGED <<rev, x, y>>
  ELSE /\ rev' = saved
       /\ x' = IF Last("x", saved) > rev THEN Last("x", saved) ELSE x
       /\ y' = IF Last("y", saved) > rev THEN Last("y", saved) ELSE y

CommitA ==
  /\ wa > 0 /\ Store(wa) /\ wa' = 0
  /\ UNCHANGED <<log, a, b, wb, row>>

CommitB ==
  /\ wb > 0 /\ Store(wb) /\ wb' = 0
  /\ row' = (row /\ ~Landed(wb))
  /\ UNCHANGED <<log, a, b, wa>>

ReopenA ==
  /\ (a # rev \/ wa > 0)
  /\ a' = rev /\ wa' = 0
  /\ UNCHANGED <<log, b, wb, row, rev, x, y>>

ReopenB ==
  /\ (b # rev \/ wb > 0)
  /\ b' = rev /\ wb' = 0
  /\ UNCHANGED <<log, a, wa, row, rev, x, y>>

Next ==
  \/ AgentLands \/ PersonLands \/ CatchUpA \/ CatchUpB \/ CommitA \/ CommitB \/ ReopenA \/ ReopenB

Spec == Init /\ [][Next]_vars

OneRevision == x = Last("x", rev) /\ y = Last("y", rev)

NeverBack == [][rev' >= rev]_vars

NoEditLost == row \/ Landed(rev)
====
