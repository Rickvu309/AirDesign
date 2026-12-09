# In House every box is square: a unit rounds a corner only on a circle

`house-corners.test.ts` draws every block, part, kit piece and slide start in both House formats and every sample, and fails on any rectangle or frame with a corner above 0 that is not a circle, naming the unit, the look, the sample and the layer. A circle has equal sides within 1 px and every corner at least half a side: a status dot, a numbered marker, an avatar, a Venn set, a pin's head. Pies, gauge arcs, map pins, silhouettes and line caps are paths or lines and have no corner to round.

A corner is rounded through a named value, so House decides it in `house.json`: set the value to `{radius.none}` there. A unit that rounds with a number in code is the fault; make it read a named value. An agent or a person may still set a radius on a layer by hand.
