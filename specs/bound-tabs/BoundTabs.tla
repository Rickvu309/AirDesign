---- MODULE BoundTabs ----
\* Two fields of one layer bound to style variables, between a person's tab and another tab (`landEdit` with
\* `boundInFold` in packages/doom/src/history/bound-in-fold.ts, `invert` and `onStandingOnly` with `boundBack`). The
\* person sets the first field by hand, which unbinds it, and may undo that. The step lands at once when the tab is
\* online with nothing queued, and otherwise waits in the queue until the tab is back. The other tab, which is always
\* caught up, writes once: it sets the first field by hand, binds it to the variable while it is unbound, or binds
\* the second field to another variable. A bind that leaves the value as it was writes only the binding.
\* A value write always lands and settles its own field's binding where it lands: the field ends unbound with the
\* written value, whatever binding the writer had read for any field, and no other field's binding changes. An undo
\* puts the value and binding back only while its step is still the value's last writer; otherwise it leaves both as
\* the other tab left them.
\* start says the first field was bound in the file. val is what the server holds: 0 the variable's value, 1 the
\* person's value, 2 the other tab's value. bound says the field follows the variable, by is the value's last writer:
\* 0 the file, 1 the person's set, 2 their undo, 3 the other tab. vVal, vBound and vBy are what the person's tab
\* shows; an undo the tab's own view shows as taken over does nothing. made counts the person's steps, queue those
\* not sent. ob is the variable the second field follows on the server, vOb in the person's tab, and rOb in the tab
\* when it made the set, which its edit carries.
\* Out of scope: a style switch, which rebinds every bound field in one edit (`reboundAfter`), and redraws, which
\* write the bindings of the fields they draw (`tests/bound-redraw.test.ts`).
EXTENDS Naturals, Sequences

VARIABLES start, val, bound, by, bVal, bBound, vVal, vBound, vBy, vbVal, vbBound, online, wentOff, made, queue, other,
  ob, vOb, rOb

vars == <<start, val, bound, by, bVal, bBound, vVal, vBound, vBy, vbVal, vbBound, online, wentOff, made, queue, other,
  ob, vOb, rOb>>

TypeOK ==
  /\ start \in BOOLEAN /\ val \in 0..2 /\ bound \in BOOLEAN /\ bVal \in 0..2 /\ bBound \in BOOLEAN
  /\ vBy \in 0..3 /\ vbVal \in 0..2 /\ vbBound \in BOOLEAN /\ by \in 0..3 /\ vVal \in 0..2 /\ vBound \in BOOLEAN
  /\ {online, wentOff} \subseteq BOOLEAN /\ made \in 0..2 /\ Len(queue) <= 2
  /\ other \in {"none", "set", "bind", "rebind"} /\ {ob, vOb, rOb} \subseteq 0..1

Init ==
  /\ start \in BOOLEAN /\ val = 0 /\ bound = start /\ by = 0 /\ vVal = 0 /\ vBound = start
  /\ bVal = 0 /\ bBound = start /\ vBy = 0 /\ vbVal = 0 /\ vbBound = start
  /\ online = TRUE /\ wentOff = FALSE /\ made = 0 /\ queue = <<>> /\ other = "none"
  /\ ob = 0 /\ vOb = 0 /\ rOb = 0

\* What the server does with the person's step e: the set writes 1 and drops the first field's binding; the undo puts
\* back the value and binding it replaced while the set is still the value's last writer. Where the server already
\* holds what it writes, it lands, since a write of what a cell holds still means the same thing. Neither reads rOb:
\* the second field keeps the binding the server holds.
Land(e) ==
  /\ IF e = 1
       THEN val' = 1 /\ bound' = FALSE /\ by' = 1 /\ bVal' = val /\ bBound' = bound
       ELSE /\ IF by = 1 THEN val' = bVal /\ bound' = bBound /\ by' = 2
               ELSE IF val = bVal /\ (~bBound \/ bound) THEN by' = 2 /\ UNCHANGED <<val, bound>>
               ELSE UNCHANGED <<val, bound, by>>
            /\ UNCHANGED <<bVal, bBound>>
  /\ ob' = ob

Shown(e) ==
  IF e = 1 THEN vVal' = 1 /\ vBound' = FALSE /\ vBy' = 1 /\ vbVal' = vVal /\ vbBound' = vBound
  ELSE vVal' = vbVal /\ vBound' = vbBound /\ vBy' = 2 /\ UNCHANGED <<vbVal, vbBound>>

\* Once the set lands, the tab learns what the server held just before it, and its queued undo puts that back.
Learned(e) == IF e = 1 THEN vbVal' = val /\ vbBound' = bound ELSE UNCHANGED <<vbVal, vbBound>>

Made(e) ==
  /\ rOb' = (IF e = 1 THEN vOb ELSE rOb)
  /\ IF e = 2 /\ vBy # 1
       THEN UNCHANGED <<val, bound, by, bVal, bBound, vVal, vBound, vBy, vbVal, vbBound, queue, ob, vOb>>
     ELSE IF online /\ queue = <<>>
       THEN Land(e) /\ Learned(e) /\ vVal' = val' /\ vBound' = bound' /\ vBy' = by' /\ vOb' = ob /\ UNCHANGED queue
       ELSE Shown(e) /\ queue' = Append(queue, e) /\ UNCHANGED <<val, bound, by, bVal, bBound, ob, vOb>>

Set == /\ made = 0 /\ made' = 1 /\ Made(1) /\ UNCHANGED <<start, online, wentOff, other>>
Undo == /\ made = 1 /\ made' = 2 /\ Made(2) /\ UNCHANGED <<start, online, wentOff, other>>

Send ==
  /\ online /\ queue # <<>>
  /\ Land(Head(queue)) /\ Learned(Head(queue)) /\ queue' = Tail(queue)
  /\ IF Tail(queue) = <<>> THEN vVal' = val' /\ vBound' = bound' /\ vBy' = by' /\ vOb' = ob
     ELSE IF queue = <<1, 2>> THEN vVal' = val /\ vBound' = bound /\ vBy' = 2 /\ vOb' = ob
     ELSE UNCHANGED <<vVal, vBound, vBy, vOb>>
  /\ UNCHANGED <<start, online, wentOff, made, other, rOb>>

Mirrored == IF online /\ queue = <<>> THEN vVal' = val' /\ vBound' = bound' /\ vBy' = by' ELSE UNCHANGED <<vVal, vBound, vBy>>

OtherSets ==
  /\ other = "none" /\ other' = "set"
  /\ val' = 2 /\ bound' = FALSE /\ by' = (IF val = 2 THEN by ELSE 3)
  /\ Mirrored
  /\ UNCHANGED <<start, bVal, bBound, vbVal, vbBound, online, wentOff, made, queue, ob, vOb, rOb>>

OtherBinds ==
  /\ other = "none" /\ ~bound /\ other' = "bind"
  /\ val' = 0 /\ bound' = TRUE /\ by' = (IF val = 0 THEN by ELSE 3)
  /\ Mirrored
  /\ UNCHANGED <<start, bVal, bBound, vbVal, vbBound, online, wentOff, made, queue, ob, vOb, rOb>>

OtherRebinds ==
  /\ other = "none" /\ other' = "rebind"
  /\ ob' = 1 - ob
  /\ IF online /\ queue = <<>> THEN vOb' = ob' ELSE UNCHANGED vOb
  /\ UNCHANGED <<start, val, bound, by, bVal, bBound, vVal, vBound, vBy, vbVal, vbBound, online, wentOff, made, queue,
       rOb>>

GoOffline ==
  /\ online /\ ~wentOff /\ online' = FALSE /\ wentOff' = TRUE
  /\ UNCHANGED <<start, val, bound, by, bVal, bBound, vVal, vBound, vBy, vbVal, vbBound, made, queue, other, ob, vOb,
       rOb>>

Reconnect ==
  /\ ~online /\ online' = TRUE
  /\ IF queue = <<>> THEN vVal' = val /\ vBound' = bound /\ vBy' = by /\ vOb' = ob
     ELSE UNCHANGED <<vVal, vBound, vBy, vOb>>
  /\ UNCHANGED <<start, val, bound, by, bVal, bBound, vbVal, vbBound, wentOff, made, queue, other, ob, rOb>>

Next == Set \/ Undo \/ Send \/ OtherSets \/ OtherBinds \/ OtherRebinds \/ GoOffline \/ Reconnect

Spec == Init /\ [][Next]_vars

Settled == online /\ queue = <<>>

\* A field that is bound shows its variable's value, on the server and, once settled, in the tab.
BoundShowsVariable == (bound => val = 0) /\ (Settled /\ vBound => vVal = 0)

\* Once the other tab wrote the value, the person's undo never changes the value or binding it left.
UndoKeepsTheirs == [][by = 3 /\ by' = 2 => val' = val /\ bound' = bound]_vars

\* With no other tab in the way, the undo puts the value and the binding back.
UndoTakesBack == Settled /\ other \in {"none", "rebind"} /\ made = 2 => val = 0 /\ bound = start

\* Every set the person makes lands, with the person's value and no binding, whatever binding the tab had read.
SetLands ==
  [][(made = 0 /\ made' = 1 /\ online /\ queue = <<>>) \/ (queue # <<>> /\ Head(queue) = 1 /\ queue' = Tail(queue))
       => val' = 1 /\ ~bound' /\ by' = 1]_vars

\* Only the other tab changes the second field's binding.
OtherKept == [][ob' # ob => other' = "rebind" /\ other = "none"]_vars

\* The tab shows what the server holds once its queue is empty.
Agreed == Settled => vVal = val /\ vBound = bound /\ vOb = ob

====
