# A drag leaves the filmstrip and the Design panel alone until it lands

`tests/browser/editor-drag-leaves-panels.spec.ts` fails when the filmstrip or the panel changes before the pointer goes up. After the drop it waits for both to change, so an observer that sees nothing cannot pass.
