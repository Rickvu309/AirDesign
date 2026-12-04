# A drag's script and main-thread work stay inside one frame, no frame of it runs past 50 ms, and its frame and delay warn over their limit

`tests/browser/editor-speed.spec.ts` drags a layer on a 40-slide deck and fails over its script, task and long-frame budgets. A frame's time is the renderer thread's own time, not the wall-clock gap. `drag-frame` and `drag-delay` warn over their limit in `metrics.json`.
