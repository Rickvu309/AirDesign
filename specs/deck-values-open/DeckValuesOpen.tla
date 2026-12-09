---- MODULE DeckValuesOpen ----
EXTENDS Naturals
\* The deck opens with f1 bound but holding the other style's value, as a tab on old code or a heal cut short leaves
\* it, and the tab that opens it owes a heal. No agent acts here; specs/deck-values holds the agent's change.
\* A deck's look is its style s, its slide size z and its own values: v1 for one name and v2 for another (0 when the
\* deck holds none). Three bound fields follow it: f1 the first name (its own value, else 10 + the style's), f2 the
\* second (its own value, else 30, the same in every style, as gap.group is today) and f3 a name of the slide size (20
\* + z). Every write lands on the server in one step (landEdit), and a look edit carries the rebound writes its writer
\* computed from what it saw (reboundAfter in packages/doom/src/model/bound.ts): a field it saw at another value than
\* the new look gives. Tab A switches style from what it saw (style, own values and fields), possibly offline, and may
\* undo it. Writer B sets the first name to 1 from what it saw, possibly offline, and may undo that. One agent, always
\* caught up, makes one more change: a slide size change, the first name set to 2, the second name set to 3, or, while
\* A holds its switch, a stroke f4 on another layer bound to a style colour (40 + the style, 0 while unbound), which
\* A's switch, made before, leaves at the old style. Doom checks a stroke, like a fill or text, against the revision
\* its writer read. An undo is reworked against the server when it is sent (onStandingOnly in
\* packages/doom/src/history/undo.ts): it puts back a cell only while its own edit is still that cell's last writer,
\* and then rebinds every field to the look it leaves; with nothing to put back it sends nothing. After a look edit
\* lands, a tab heals: it sends the writes that bring every bound field to the look the server holds, landing only on
\* the revision it read, with that revision as the base of every field it writes (healEdit in
\* packages/live/src/doom-heal.ts); a refused heal is read again and resent, so it is one step here.
VARIABLES s, z, v1, v2, f1, f2, f3, f4, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore, other, due

vars == <<s, z, v1, v2, f1, f2, f3, f4, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore, other, due>>

One(style, own) == IF own = 0 THEN 10 + style ELSE own
Two(style, own) == IF own = 0 THEN 30 ELSE own
Four(style) == IF f4 = 0 THEN 0 ELSE 40 + style

Init ==
  /\ s = 0 /\ z = 0 /\ v1 = 0 /\ v2 = 0 /\ f1 = 11 /\ f2 = 30 /\ f3 = 20 /\ f4 = 0
  /\ sBy = "file" /\ v1By = "file"
  /\ a = "idle" /\ aS = 0 /\ aV1 = 0 /\ aV2 = 0 /\ aF1 = 11 /\ aF2 = 30 /\ aBefore = 0
  /\ b = "idle" /\ bS = 0 /\ bF1 = 11 /\ bBefore = 0
  /\ other = "opened" /\ due = TRUE

Rebound(field, seen, wanted) == IF wanted # seen THEN wanted ELSE field

Switch ==
  /\ a = "idle" /\ a' = "held" /\ aS' = s /\ aV1' = v1 /\ aV2' = v2 /\ aF1' = f1 /\ aF2' = f2
  /\ UNCHANGED <<s, z, v1, v2, f1, f2, f3, f4, sBy, v1By, aBefore, b, bS, bF1, bBefore, other, due>>

SendSwitch ==
  /\ a = "held" /\ a' = "switched"
  /\ s' = 1 - aS /\ sBy' = "A" /\ aBefore' = s
  /\ f1' = Rebound(f1, aF1, One(1 - aS, aV1)) /\ f2' = Rebound(f2, aF2, Two(1 - aS, aV2))
  /\ due' = TRUE
  /\ UNCHANGED <<z, v1, v2, f3, f4, v1By, aS, aV1, aV2, aF1, aF2, b, bS, bF1, bBefore, other>>

UndoSwitch ==
  /\ a = "switched" /\ a' = "undone"
  /\ IF sBy = "A"
       THEN /\ s' = aBefore /\ sBy' = "undo A" /\ due' = TRUE
            /\ f1' = One(aBefore, v1) /\ f2' = Two(aBefore, v2) /\ f3' = 20 + z /\ f4' = Four(aBefore)
       ELSE UNCHANGED <<s, sBy, f1, f2, f3, f4, due>>
  /\ UNCHANGED <<z, v1, v2, v1By, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore, other>>

SetOwn ==
  /\ b = "idle" /\ b' = "held" /\ bS' = s /\ bF1' = f1
  /\ UNCHANGED <<s, z, v1, v2, f1, f2, f3, f4, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, bBefore, other, due>>

SendOwn ==
  /\ b = "held" /\ b' = "set"
  /\ v1' = 1 /\ v1By' = "B" /\ bBefore' = v1
  /\ f1' = Rebound(f1, bF1, One(bS, 1))
  /\ due' = TRUE
  /\ UNCHANGED <<s, z, v2, f2, f3, f4, sBy, a, aS, aV1, aV2, aF1, aF2, aBefore, bS, bF1, other>>

UndoOwn ==
  /\ b = "set" /\ b' = "undone"
  /\ IF v1By = "B"
       THEN /\ v1' = bBefore /\ v1By' = "undo B" /\ due' = TRUE
            /\ f1' = One(s, bBefore) /\ f2' = Two(s, v2) /\ f3' = 20 + z /\ f4' = Four(s)
       ELSE UNCHANGED <<v1, v1By, f1, f2, f3, f4, due>>
  /\ UNCHANGED <<s, z, v2, sBy, a, aS, aV1, aV2, aF1, aF2, aBefore, bS, bF1, bBefore, other>>

AgentResizes ==
  /\ other = "none" /\ other' = "size"
  /\ z' = 1 /\ f3' = 21 /\ f1' = One(s, v1) /\ f2' = Two(s, v2) /\ f4' = Four(s) /\ due' = TRUE
  /\ UNCHANGED <<s, v1, v2, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore>>

AgentSetsSame ==
  /\ other = "none" /\ other' = "same"
  /\ v1' = 2 /\ v1By' = "agent" /\ f1' = One(s, 2) /\ f2' = Two(s, v2) /\ f3' = 20 + z /\ f4' = Four(s) /\ due' = TRUE
  /\ UNCHANGED <<s, z, v2, sBy, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore>>

AgentSetsOther ==
  /\ other = "none" /\ other' = "other"
  /\ v2' = 3 /\ f2' = 3 /\ f1' = One(s, v1) /\ f3' = 20 + z /\ f4' = Four(s) /\ due' = TRUE
  /\ UNCHANGED <<s, z, v1, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore>>

AgentBindsStroke ==
  /\ other = "none" /\ other' = "stroke" /\ a = "held" /\ f4' = 40 + s
  /\ UNCHANGED <<s, z, v1, v2, f1, f2, f3, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore, due>>

Heal ==
  /\ due /\ due' = FALSE
  /\ f1' = One(s, v1) /\ f2' = Two(s, v2) /\ f3' = 20 + z /\ f4' = Four(s)
  /\ UNCHANGED <<s, z, v1, v2, sBy, v1By, a, aS, aV1, aV2, aF1, aF2, aBefore, b, bS, bF1, bBefore, other>>

Next ==
  Switch \/ SendSwitch \/ UndoSwitch \/ SetOwn \/ SendOwn \/ UndoOwn \/ AgentResizes \/ AgentSetsSame \/
    AgentSetsOther \/ AgentBindsStroke \/ Heal

Spec == Init /\ [][Next]_vars

Settled == a # "held" /\ b # "held" /\ ~due

\* Once every send has landed and the heal ran, every bound field shows the look the server holds.
BoundFollowsLook == Settled => f1 = One(s, v1) /\ f2 = Two(s, v2) /\ f3 = 20 + z /\ f4 = Four(s)

\* A value a writer sets always lands, whatever it saw.
OwnValueLands == [][b = "held" /\ b' = "set" => v1' = 1]_vars

\* A style switch and a size change never change a deck's own values.
LookKeepsValues ==
  [][(a = "held" /\ a' = "switched") \/ (other = "none" /\ other' = "size") => v1' = v1 /\ v2' = v2]_vars

\* Undo puts back what the server held before its edit, only while its edit is still that cell's last writer.
UndoPutsBackOwn ==
  [][/\ a = "switched" /\ a' = "undone" => IF sBy = "A" THEN s' = aBefore ELSE s' = s
     /\ b = "set" /\ b' = "undone" => IF v1By = "B" THEN v1' = bBefore ELSE v1' = v1]_vars

\* Only the agent's own change moves the second name.
OtherNameKept == [][v2' # v2 => other' = "other" /\ other = "none"]_vars
====
