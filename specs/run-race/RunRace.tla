---- MODULE RunRace ----
\* Two agent calls overlap on one layer. Each call opens the deck, then saves one write, each in a
\* run of its own. Call a writes the layer's box. Call b writes the same box, or its opacity when
\* same is FALSE. ver is the box's version and atA and atB are the box version each call opened.
\* The server lands a call only when the property it writes has not moved since the call opened the
\* deck. lost marks a write that replaced a change its call never saw.
EXTENDS Naturals

VARIABLES same, callA, callB, ver, atA, atB, lost

vars == <<same, callA, callB, ver, atA, atB, lost>>

Phases == {"idle", "open", "saved", "refused"}

TypeOK ==
  /\ same \in BOOLEAN /\ lost \in BOOLEAN
  /\ callA \in Phases /\ callB \in Phases
  /\ ver \in 0..2 /\ atA \in 0..2 /\ atB \in 0..2

Init ==
  /\ same \in BOOLEAN
  /\ callA = "idle" /\ callB = "idle"
  /\ ver = 0 /\ atA = 0 /\ atB = 0 /\ lost = FALSE

OpenA == callA = "idle" /\ callA' = "open" /\ atA' = ver /\ UNCHANGED <<same, callB, ver, atB, lost>>

OpenB == callB = "idle" /\ callB' = "open" /\ atB' = ver /\ UNCHANGED <<same, callA, ver, atA, lost>>

SaveA ==
  /\ callA = "open"
  /\ IF atA # ver
     THEN callA' = "refused" /\ UNCHANGED <<ver, lost>>
     ELSE callA' = "saved" /\ ver' = ver + 1 /\ lost' = (lost \/ atA # ver)
  /\ UNCHANGED <<same, callB, atA, atB>>

SaveB ==
  /\ callB = "open"
  /\ CASE ~same -> callB' = "saved" /\ UNCHANGED <<ver, lost>>
       [] same /\ atB # ver -> callB' = "refused" /\ UNCHANGED <<ver, lost>>
       [] OTHER -> callB' = "saved" /\ ver' = ver + 1 /\ lost' = (lost \/ atB # ver)
  /\ UNCHANGED <<same, callA, atA, atB>>

Next == OpenA \/ OpenB \/ SaveA \/ SaveB

Spec == Init /\ [][Next]_vars

\* A call never replaces a change saved while it ran. Harm: one agent's work vanishes unseen.
NoLostChange == ~lost

\* Two overlapping calls that write different properties both land. Harm: agents that work side by
\* side refuse each other for nothing.
ApartBothLand == ~same => callA # "refused" /\ callB # "refused"

\* Of two overlapping calls, one always lands. Harm: both agents are sent back and nothing is saved.
OneLands == ~(callA = "refused" /\ callB = "refused")
====
