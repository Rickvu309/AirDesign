---- MODULE RunUndoHeal ----
EXTENDS Naturals
\* Two cards, each with a radius bound to a style variable: 10 + s in style s, or the deck's own value 30 once a
\* person sets it. An agent's run deletes both cards. A style switch or a deck value rewrites every bound field of a
\* layer on the deck in the same edit and passes over a deleted card, since Doom refuses a write to one (reboundAfter
\* in packages/doom/src/model/bound.ts). A person may set one card's radius by hand to 3, which unbinds it. The agent
\* undoes its run on the server with no tab open: the undo puts back what the server held before the delete (undo in
\* packages/doom/src/history/undo.ts), and under the same write lock the server heals the layers that came back
\* (healBack in packages/agent/src/heal-back.ts, on healWrites in bound.ts) before anyone else can write.
CONSTANTS Cards

VARIABLES s, v, f, b, p, c, lock, hand, switches

vars == <<s, v, f, b, p, c, lock, hand, switches>>

Want(style, value) == IF value = 30 THEN 30 ELSE 10 + style

Init ==
  /\ s = 0 /\ v = 0 /\ f = [i \in Cards |-> 10] /\ b = [i \in Cards |-> TRUE] /\ p = [i \in Cards |-> TRUE]
  /\ c = "idle" /\ lock = "none" /\ hand = 0 /\ switches = 0

Rebound(style, value) == [i \in Cards |-> IF p[i] /\ b[i] THEN Want(style, value) ELSE f[i]]

Switch ==
  /\ lock = "none" /\ switches < 2 /\ switches' = switches + 1
  /\ s' = 1 - s /\ f' = Rebound(1 - s, v)
  /\ UNCHANGED <<v, b, p, c, lock, hand>>

Value ==
  /\ lock = "none" /\ v = 0 /\ v' = 30 /\ f' = Rebound(s, 30)
  /\ UNCHANGED <<s, b, p, c, lock, hand, switches>>

Hand(i) ==
  /\ lock = "none" /\ hand = 0 /\ p[i] /\ hand' = i
  /\ f' = [f EXCEPT ![i] = 3] /\ b' = [b EXCEPT ![i] = FALSE]
  /\ UNCHANGED <<s, v, p, c, lock, switches>>

Delete ==
  /\ lock = "none" /\ c = "idle" /\ c' = "deleted" /\ p' = [i \in Cards |-> FALSE]
  /\ UNCHANGED <<s, v, f, b, lock, hand, switches>>

Undo ==
  /\ lock = "none" /\ c = "deleted" /\ c' = "back" /\ p' = [i \in Cards |-> TRUE] /\ lock' = "agent"
  /\ UNCHANGED <<s, v, f, b, hand, switches>>

Heal ==
  /\ lock = "agent" /\ lock' = "none"
  /\ f' = [i \in Cards |-> IF b[i] THEN Want(s, v) ELSE f[i]]
  /\ UNCHANGED <<s, v, b, p, c, hand, switches>>

Next == Switch \/ Value \/ Delete \/ Undo \/ Heal \/ \E i \in Cards : Hand(i)

Spec == Init /\ [][Next]_vars

\* Once the server lets go of the deck, every bound card on it shows the deck's look.
BoundFollowsLook == lock = "none" => \A i \in Cards : p[i] /\ b[i] => f[i] = Want(s, v)

\* Only a hand-set radius is unbound, and it keeps its value.
HandKept == \A i \in Cards : b[i] = (hand # i) /\ (hand = i => f[i] = 3)
====
