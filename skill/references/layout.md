# GDSII to 3D

Open the generated index.html in a WebGL browser. Pick a cell, compare Top with Front and vary Cutaway in 3D. File selection stays in the browser. A saved page built with user geometry contains those coordinates.

Use examples/process.json as the process profile format. Supply layer/datatype strings for the six roles and all vertical dimensions in micrometres. The sample uses invented drawing numbers and illustrative heights. Use the correct process map with each file. Only the single-metal stack shown in this example is supported.

The reader supports small Manhattan layouts with signed coordinates, flat-ended and square-ended paths, nested references, arrays, reflections and relative rotations in 90° steps. It reports unmapped layer pairs. It rejects unsupported edge directions. The displayed dimensions are geometry readings. No net bias is inferred.
