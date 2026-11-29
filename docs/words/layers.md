# Layers

The words for how the layers on a slide stack, show and hold still.

## Language

**hidden**:
A layer that does not paint on the slide, in the filmstrip or when presenting, the node's `hidden`.
_Avoid_: invisible, skipped (a slide that is `skipped` is left out when presenting)

**locked**:
A layer a person cannot pick or move on the slide, the node's `locked`. An agent can still change it.
_Avoid_: frozen, pinned

**layer order**:
Which layer paints in front of which.
_Avoid_: z-index, stacking order

**fits its layers**:
What a group does after a layer joins or leaves it: its box becomes the box around its layers, and every layer stays where it shows.
_Avoid_: hug (an auto layout frame's size setting), refit, resize to fit
