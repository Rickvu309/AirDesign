# A press inside the live Grid slide belongs to that slide's editor alone

`tests/browser/grid-editing-marquee.spec.ts` fails when a layer drag on the live slide shows the slide ghost or marks the Grid as dragging, and when a drag on its blank paint draws anything but the layer box.
