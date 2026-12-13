---- MODULE PictureLater ----
\* A studio figure's turn saved at release while its print is drawn later (`writeTurn` and `settle` in
\* apps/web/src/editor/deck-session/figure-writes.ts over `push` in packages/live/src/doom-deck.ts).
\* The deck holds the figure's pose O (0 at the start, 1 for this tab's turn, 2 for another tab's), the pose
\* its picture shows (pic), and which of two waiting marks it carries while it waits for
\* its print (wait, 0 for none).
\* A turn writes the pose and marks the picture waiting in one edit, which is the person's undo step. A print
\* that answers writes the picture only while the deck still holds the pose it was drawn for and the picture
\* waits; it follows the edit that wrote the pose, so it joins that edit's undo step and never makes its own.
\* Another tab may turn the figure once and print its own turn. This tab may close; an editor opened later
\* draws a picture that still waits. Edits are numbered from 1 in the order they land. wO and wF name the
\* edit that wrote the pose and the picture last. A step holds the person's edit (me), the edits
\* undo owns (onces: me and the prints that followed it), the cells it wrote and the values it replaced.
\* A turn always rewrites the picture, as it swaps between two waiting marks. An undo's write that leaves the
\* picture as it was does not land, so its last writer stays (`changingWrites`); a write of the pose always
\* lands, as the pose is a link written with its base. A tab draws a waiting picture only
\* when its own edit was the last to write the pose or the picture, or when it opens on one.
\* An undo puts back each cell the step wrote whose last writer it owns (`invert`); with none it answers
\* nothing and drops the step. A turn that lands pushes its own step on the other stack.
\* pW names the person edit that last set the pose, so it ignores prints: an undo that puts the pose back
\* should do so exactly when pW is the step's own edit. want is the pose the person's last act leaves.
EXTENDS Integers, Sequences, FiniteSets

VARIABLES pose, pic, wait, wO, wF, pW, n, us, rs, mine, bMine, asked, open, healed, aTurned, bTurned,
  bPrinting, presses, want

vars == <<pose, pic, wait, wO, wF, pW, n, us, rs, mine, bMine, asked, open, healed, aTurned, bTurned,
  bPrinting, presses, want>>

W(c) == IF c = "O" THEN wO ELSE wF
Now == [O |-> pose, P |-> pic, W |-> wait]
Waits == wait # 0
Marked == IF wait = 1 THEN 2 ELSE 1
Step(me, cells) == [me |-> me, onces |-> {me}, cells |-> cells, was |-> Now]
Owned(s) == {c \in s.cells : W(c) \in s.onces}
Latest == IF wO >= wF THEN wO ELSE wF

Init ==
  /\ pose = 0 /\ pic = 0 /\ wait = 0 /\ wO = 0 /\ wF = 0 /\ pW = 0 /\ n = 0
  /\ us = <<>> /\ rs = <<>> /\ mine = {} /\ bMine = {} /\ asked = {} /\ open = TRUE /\ healed = FALSE
  /\ aTurned = FALSE /\ bTurned = FALSE /\ bPrinting = FALSE /\ presses = 0 /\ want = 0

TurnA ==
  /\ open /\ ~aTurned /\ pose # 1
  /\ us' = Append(us, Step(n + 1, {"O", "F"})) /\ rs' = <<>>
  /\ pose' = 1 /\ wait' = Marked /\ wO' = n + 1 /\ wF' = n + 1 /\ pW' = n + 1 /\ n' = n + 1
  /\ asked' = asked \cup {1} /\ aTurned' = TRUE /\ want' = 1 /\ mine' = mine \cup {n + 1}
  /\ UNCHANGED <<pic, bMine, open, healed, bTurned, bPrinting, presses>>

Joined(stack) ==
  LET found == {i \in 1..Len(stack) : wO \in stack[i].onces}
      at == IF found = {} THEN 0 ELSE CHOOSE i \in found : \A j \in found : j <= i
  IN [i \in 1..Len(stack) |-> IF i = at THEN [stack[i] EXCEPT !.onces = @ \cup {n + 1}] ELSE stack[i]]

PrintA(p) ==
  /\ open /\ p \in asked
  /\ asked' = asked \ {p}
  /\ IF pose = p /\ Waits /\ Latest \in mine
       THEN /\ pic' = p /\ wait' = 0 /\ wO' = n + 1 /\ wF' = n + 1 /\ n' = n + 1
            /\ us' = Joined(us) /\ rs' = Joined(rs) /\ mine' = mine \cup {n + 1}
       ELSE UNCHANGED <<pic, wait, wO, wF, n, us, rs, mine>>
  /\ UNCHANGED <<pose, pW, bMine, open, healed, aTurned, bTurned, bPrinting, presses, want>>

TurnB ==
  /\ ~bTurned /\ pose # 2
  /\ pose' = 2 /\ wait' = Marked /\ wO' = n + 1 /\ wF' = n + 1 /\ pW' = n + 1 /\ n' = n + 1
  /\ bTurned' = TRUE /\ bPrinting' = TRUE /\ want' = 2 /\ bMine' = {n + 1}
  /\ UNCHANGED <<pic, us, rs, mine, asked, open, healed, aTurned, presses>>

PrintB ==
  /\ bPrinting /\ bPrinting' = FALSE
  /\ IF pose = 2 /\ Waits /\ Latest \in bMine
       THEN /\ pic' = 2 /\ wait' = 0 /\ wO' = n + 1 /\ wF' = n + 1 /\ n' = n + 1
       ELSE UNCHANGED <<pic, wait, wO, wF, n>>
  /\ UNCHANGED <<pose, pW, us, rs, mine, bMine, asked, open, healed, aTurned, bTurned, presses, want>>

Turn(from, to, onFrom, onTo) ==
  LET s == from[Len(from)]
      put == Owned(s)
  IN /\ Len(from) > 0
     /\ presses' = presses + 1
     /\ onFrom' = SubSeq(from, 1, Len(from) - 1)
     /\ IF put = {}
          THEN /\ UNCHANGED <<pose, pic, wait, wO, wF, pW, n, mine, asked>> /\ onTo' = onTo
          ELSE /\ pose' = IF "O" \in put THEN s.was.O ELSE pose
               /\ pic' = IF "F" \in put THEN s.was.P ELSE pic
               /\ wait' = IF "F" \in put THEN s.was.W ELSE wait
               /\ wO' = IF "O" \in put THEN n + 1 ELSE wO
               /\ wF' = IF "F" \in put /\ (s.was.P # pic \/ s.was.W # wait) THEN n + 1 ELSE wF
               /\ pW' = IF "O" \in put THEN n + 1 ELSE pW
               /\ n' = n + 1 /\ mine' = mine \cup {n + 1}
               /\ onTo' = Append(onTo, Step(n + 1, put))
               /\ asked' = IF "O" \in put /\ s.was.O # pose /\ wait' # 0
                             THEN asked \cup {pose'} ELSE asked
     /\ want' = IF pW = s.me THEN s.was.O ELSE want
     /\ UNCHANGED <<bMine, open, healed, aTurned, bTurned, bPrinting>>

Undo == presses < 2 /\ open /\ Turn(us, rs, us, rs)
Redo == presses < 2 /\ open /\ Turn(rs, us, rs, us)

Close ==
  /\ open /\ open' = FALSE /\ asked' = {}
  /\ UNCHANGED <<pose, pic, wait, wO, wF, pW, n, us, rs, mine, bMine, healed, aTurned, bTurned, bPrinting, presses, want>>

Heal ==
  /\ ~open /\ ~healed /\ healed' = TRUE
  /\ IF Waits
       THEN /\ pic' = pose /\ wait' = 0 /\ wO' = n + 1 /\ wF' = n + 1 /\ n' = n + 1
       ELSE UNCHANGED <<pic, wait, wO, wF, n>>
  /\ UNCHANGED <<pose, pW, us, rs, mine, bMine, asked, open, aTurned, bTurned, bPrinting, presses, want>>

Next ==
  \/ TurnA \/ \E p \in {1, 2} : PrintA(p) \/ TurnB \/ PrintB \/ Undo \/ Redo \/ Close \/ Heal

Spec == Init /\ [][Next]_vars

TurnKept == pose = want
PictureTrue == ~Waits => pic = pose
StepsArePersons == Len(us) + Len(rs) <= 1
Settles == (asked = {} /\ ~bPrinting /\ (open \/ healed)) => ~Waits
====
