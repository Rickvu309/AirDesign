Show why typing in our editor feels slow, and how the same key press can show up sooner without doing less work.

The wait from a key press until the screen changes has three parts:

1. Input delay: the page is busy with other tasks, so the code for the key press cannot start yet.
2. Processing: the code for the key press runs.
3. Presentation delay: the browser draws the next frame.

Today that code does four things before the browser may draw: update the text box, update the word count, check the spelling and save. Only the first one has to be done before the next frame.

After the change it updates the text box, lets the browser draw, and then does the other three. The input delay and the drawing take as long as before. The processing part gets much shorter, so the letter shows up sooner. We aim for 200 milliseconds or less from the key press to the frame.
