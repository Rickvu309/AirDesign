---- MODULE HandMarks ----
EXTENDS Naturals
\* One layer inside a block drawn fresh, so its root carries hand.block. Its field f (a fill, or an opacity, whose mark
\* format 6 reads and a writing tab sends beside it) shows what the block's
\* drawing gives for its style s, Draw(s), unless it is marked: m is its hand.<field> cell. A hand write writes the
\* field and its mark in one edit (settledStep and handWrites in packages/doom/src/model/linked-block.ts); a redraw
\* (compileRebuild in packages/doom/src/intents/intent-rebuild.ts) keeps a marked field, draws an unmarked one, and
\* never writes a mark. The server lands each edit whole. fBy and mBy name each cell's last writer; an undo puts back
\* a cell only while its own edit is still that cell's last writer (invert in packages/doom/src/history/invert.ts),
\* and a mark only together with its field (marksWithFields in packages/doom/src/history/undo.ts). Tab A sets the
\* field by hand (5) and may undo, then redo; a person's write needs nothing it saw, so its send at any point stands
\* for an offline tab replaying it. An agent run sets it (7) and may be undone. Tab B works out a style switch from
\* what it saw and sends it later. A redraw writes an unmarked field against the revision it read, so a switch that
\* writes the field after it moved is refused and worked out again on the server's state; one that saw the field
\* marked writes nothing to it and lands as it is. An agent may release a marked field (update with release in
\* packages/agent/src/block-release.ts) in a run of its own: one redraw at the block's own props that draws the
\* field and drops its mark together, which the agent may undo like any edit. Both write the block's root, so a switch
\* held across either is refused and worked out again on the server's state (moved).
VARIABLES s, f, m, fBy, mBy, fRev, a, aF, aM, run, runF, runM, b, bRev, bM, moved

vars == <<s, f, m, fBy, mBy, fRev, a, aF, aM, run, runF, runM, b, bRev, bM, moved>>

Hand == {5, 7}
Draw(ss) == 10 + ss

Init ==
  /\ s = 0 /\ f = Draw(0) /\ m = FALSE /\ fBy = "draw" /\ mBy = "none" /\ fRev = 0
  /\ a = "idle" /\ aF = 0 /\ aM = FALSE
  /\ run = "idle" /\ runF = 0 /\ runM = FALSE
  /\ b = "idle" /\ bRev = 0 /\ bM = FALSE /\ moved = FALSE

Send ==
  /\ a = "idle" /\ a' = "set"
  /\ aF' = f /\ aM' = m
  /\ f' = 5 /\ m' = TRUE /\ fBy' = "A" /\ mBy' = "A" /\ fRev' = fRev + 1
  /\ UNCHANGED <<s, run, runF, runM, b, bRev, bM, moved>>

Undo ==
  /\ a = "set" /\ a' = "undone"
  /\ IF fBy = "A" THEN f' = aF /\ fBy' = "undo A" /\ fRev' = fRev + 1 ELSE UNCHANGED <<f, fBy, fRev>>
  /\ IF fBy = "A" /\ mBy = "A" THEN m' = aM /\ mBy' = "undo A" ELSE UNCHANGED <<m, mBy>>
  /\ UNCHANGED <<s, aF, aM, run, runF, runM, b, bRev, bM, moved>>

Redo ==
  /\ a = "undone" /\ a' = "redone"
  /\ IF fBy = "undo A" THEN f' = 5 /\ fBy' = "A" /\ fRev' = fRev + 1 ELSE UNCHANGED <<f, fBy, fRev>>
  /\ IF fBy = "undo A" /\ mBy = "undo A" THEN m' = TRUE /\ mBy' = "A" ELSE UNCHANGED <<m, mBy>>
  /\ UNCHANGED <<s, aF, aM, run, runF, runM, b, bRev, bM, moved>>

AgentSets ==
  /\ run = "idle" /\ run' = "set"
  /\ runF' = f /\ runM' = m
  /\ f' = 7 /\ m' = TRUE /\ fBy' = "agent" /\ mBy' = "agent" /\ fRev' = fRev + 1
  /\ UNCHANGED <<s, a, aF, aM, b, bRev, bM, moved>>

RunUndo ==
  /\ run = "set" /\ run' = "undone"
  /\ IF fBy = "agent" THEN f' = runF /\ fBy' = "run undo" /\ fRev' = fRev + 1 ELSE UNCHANGED <<f, fBy, fRev>>
  /\ IF fBy = "agent" /\ mBy = "agent" THEN m' = runM /\ mBy' = "run undo" ELSE UNCHANGED <<m, mBy>>
  /\ UNCHANGED <<s, a, aF, aM, runF, runM, b, bRev, bM, moved>>

HoldSwitch ==
  /\ b = "idle" /\ b' = "held" /\ bRev' = fRev /\ bM' = m /\ moved' = FALSE
  /\ UNCHANGED <<s, f, m, fBy, mBy, fRev, a, aF, aM, run, runF, runM>>

SendSwitch ==
  /\ b = "held" /\ b' = "switched"
  /\ s' = 1 - s
  /\ f' = IF moved THEN (IF m THEN f ELSE Draw(1 - s))
          ELSE IF bM THEN f ELSE IF fRev = bRev THEN Draw(1 - s) ELSE IF m THEN f ELSE Draw(1 - s)
  /\ IF f' # f THEN fBy' = "draw" /\ fRev' = fRev + 1 ELSE UNCHANGED <<fBy, fRev>>
  /\ UNCHANGED <<m, mBy, a, aF, aM, run, runF, runM, bRev, bM, moved>>

Release ==
  /\ run = "idle" /\ m /\ run' = "released"
  /\ runF' = f /\ runM' = m
  /\ f' = Draw(s) /\ m' = FALSE /\ fBy' = "release" /\ mBy' = "release" /\ fRev' = fRev + 1
  /\ moved' = (b = "held")
  /\ UNCHANGED <<s, a, aF, aM, b, bRev, bM>>

ReleaseUndo ==
  /\ run = "released" /\ run' = "release undone"
  /\ IF fBy = "release" THEN f' = runF /\ fBy' = "release undo" /\ fRev' = fRev + 1 ELSE UNCHANGED <<f, fBy, fRev>>
  /\ IF fBy = "release" /\ mBy = "release" THEN m' = runM /\ mBy' = "release undo" ELSE UNCHANGED <<m, mBy>>
  /\ moved' = (moved \/ b = "held")
  /\ UNCHANGED <<s, a, aF, aM, runF, runM, b, bRev, bM>>

Next == Send \/ Undo \/ Redo \/ AgentSets \/ RunUndo \/ HoldSwitch \/ SendSwitch \/ Release \/ ReleaseUndo

Spec == Init /\ [][Next]_vars

TypeOK == f \in Hand \cup {Draw(0), Draw(1)} /\ m \in BOOLEAN

\* A field holds a value set by hand exactly when it carries its mark.
MarkMeansHand == m <=> f \in Hand

\* A style switch never moves a marked field and never writes a mark.
RedrawKeepsHand == [][SendSwitch => (m => f' = f) /\ m' = m /\ mBy' = mBy]_vars

\* Known broken (HandMarks.known.cfg): a switch worked out while the field was marked lands after an undo took the
\* mark away, and leaves that unmarked field at the old style's drawing until the next redraw. A redraw's writes
\* carry the revision they read only for the cells they write; a stale view is its own family of faults.
RedrawDrawsUnmarked == [][SendSwitch => (~m' => f' = Draw(s'))]_vars

\* A release draws the field from the block and drops its mark in the same edit.
ReleaseDraws == [][Release => ~m' /\ f' = Draw(s')]_vars

\* A hand write always lands, with its mark.
HandLands == [][(Send \/ AgentSets) => m' /\ f' \in Hand]_vars
====
