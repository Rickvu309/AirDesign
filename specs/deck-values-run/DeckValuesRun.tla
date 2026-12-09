---- MODULE DeckValuesRun ----
EXTENDS Naturals
\* A deck's look is its style s, its slide size z and its own value v for one name (0 when it holds none). Two bound
\* fields follow it: f1 the name (its own value, else 10 + the style's) and f3 a name of the slide size (20 + z). No tab
\* is open to heal: each write below lands in one step with the rebound writes its writer computed on the server's
\* fold (landCompiled in packages/doom/src/history/land.ts); a writer that read an older fold is refused by the bases
\* of those writes and reads again, so it is not a step here. Two agent runs set the name, to 1 and to 2
\* (variables({ values }) in packages/agent/src/operations/variables.ts), each stopped when its call ends
\* (airdesign_stop_run; while a run is open a person's edit closes that layer to it), and each may be undone whole (undo_run:
\* invertRun, then the rebound writes for the look it leaves). A person clears the deck's values from the panel and may
\* press Ctrl+Z on that (undo in packages/doom/src/history/undo.ts). Once, a person switches style or a third agent
\* changes the slide size. An undo puts back the name only while its own edit is still the name's last writer.
VARIABLES s, z, v, vBy, f1, f3, r1, r1Before, r2, r2Before, p, pBefore, look

vars == <<s, z, v, vBy, f1, f3, r1, r1Before, r2, r2Before, p, pBefore, look>>

One(style, own) == IF own = 0 THEN 10 + style ELSE own

Init ==
  /\ s = 0 /\ z = 0 /\ v = 0 /\ vBy = "file" /\ f1 = 10 /\ f3 = 20
  /\ r1 = "none" /\ r1Before = 0 /\ r2 = "none" /\ r2Before = 0
  /\ p = "idle" /\ pBefore = 0 /\ look = "none"

RunOne ==
  /\ r1 = "none" /\ r1' = "landed" /\ r1Before' = v
  /\ v' = 1 /\ vBy' = "run 1" /\ f1' = One(s, 1)
  /\ UNCHANGED <<s, z, f3, r2, r2Before, p, pBefore, look>>

RunTwo ==
  /\ r2 = "none" /\ r2' = "landed" /\ r2Before' = v
  /\ v' = 2 /\ vBy' = "run 2" /\ f1' = One(s, 2)
  /\ UNCHANGED <<s, z, f3, r1, r1Before, p, pBefore, look>>

UndoRunOne ==
  /\ r1 = "landed" /\ r1' = "undone"
  /\ IF vBy = "run 1"
       THEN v' = r1Before /\ vBy' = "undo run 1" /\ f1' = One(s, r1Before)
       ELSE UNCHANGED <<v, vBy, f1>>
  /\ UNCHANGED <<s, z, f3, r1Before, r2, r2Before, p, pBefore, look>>

UndoRunTwo ==
  /\ r2 = "landed" /\ r2' = "undone"
  /\ IF vBy = "run 2"
       THEN v' = r2Before /\ vBy' = "undo run 2" /\ f1' = One(s, r2Before)
       ELSE UNCHANGED <<v, vBy, f1>>
  /\ UNCHANGED <<s, z, f3, r1, r1Before, r2Before, p, pBefore, look>>

Clear ==
  /\ p = "idle" /\ v # 0 /\ p' = "cleared" /\ pBefore' = v
  /\ v' = 0 /\ vBy' = "person" /\ f1' = One(s, 0)
  /\ UNCHANGED <<s, z, f3, r1, r1Before, r2, r2Before, look>>

UndoClear ==
  /\ p = "cleared" /\ p' = "undone"
  /\ IF vBy = "person"
       THEN v' = pBefore /\ vBy' = "undo person" /\ f1' = One(s, pBefore)
       ELSE UNCHANGED <<v, vBy, f1>>
  /\ UNCHANGED <<s, z, f3, r1, r1Before, r2, r2Before, pBefore, look>>

Switch ==
  /\ look = "none" /\ look' = "switched"
  /\ s' = 1 - s /\ f1' = One(1 - s, v)
  /\ UNCHANGED <<z, v, vBy, f3, r1, r1Before, r2, r2Before, p, pBefore>>

Resize ==
  /\ look = "none" /\ look' = "resized"
  /\ z' = 1 /\ f3' = 21 /\ f1' = One(s, v)
  /\ UNCHANGED <<s, v, vBy, r1, r1Before, r2, r2Before, p, pBefore>>

Next == RunOne \/ RunTwo \/ UndoRunOne \/ UndoRunTwo \/ Clear \/ UndoClear \/ Switch \/ Resize

Spec == Init /\ [][Next]_vars

\* With no tab open to heal, every bound field shows the look the server holds after every landed change.
BoundFollowsLookWithoutATab == f1 = One(s, v) /\ f3 = 20 + z

\* A style switch and a size change never change the deck's own value.
LookKeepsValue == [][look = "none" /\ look' # "none" => v' = v]_vars

\* An undo, of a run or of a person's clear, puts back what the server held before its edit, only while its edit is
\* still the name's last writer, and never writes over a later write.
UndoPutsBackOwn ==
  [][/\ r1 = "landed" /\ r1' = "undone" => IF vBy = "run 1" THEN v' = r1Before ELSE v' = v
     /\ r2 = "landed" /\ r2' = "undone" => IF vBy = "run 2" THEN v' = r2Before ELSE v' = v
     /\ p = "cleared" /\ p' = "undone" => IF vBy = "person" THEN v' = pBefore ELSE v' = v]_vars

\* The later of two writers of one name wins.
LaterWriterWins == [][(r1 = "none" /\ r1' = "landed" => v' = 1) /\ (r2 = "none" /\ r2' = "landed" => v' = 2)]_vars
====
