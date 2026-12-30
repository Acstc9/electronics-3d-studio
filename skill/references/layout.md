# GDSII to 3D

1. Use Node.js 24. Run `node <studio>/scripts/studio.cjs gds <folder>` for the synthetic inverter, array and two transistor cells. For other designs append `sky130`, `sg13g2`, `sg13cmos5l` or a process JSON path followed by one or more GDSII files.
2. Open index.html offline. Start with **Cells**, inspect the instance transform and descend to a master. **Up** restores the parent. Compare **Show blocks** with **Show detail**. An array stays compact until the parent is expanded.
3. Check the database unit, mask pairs and contact counts. The layer and vertical schema is in examples/process.json. Use the correct metal order, eligible lower landings and labels. Profiles can provide separate 3D and Top colors. See docs/gds-layout.md at the Studio root for the process schema.
4. Select **Open… → Link SPICE…** with a flat MOS subcircuit. Compare selected symbols, G/D/S/B pins and wire highlights in both directions. Check one connected net and an expected disconnection. Leave unresolved S/D orientation and missing body taps visible. Use the matched names when explaining an OTA or inverter.
5. For a reproducible offline collection, use buildLibrary in gds/prepare.cjs. Each source specifies file and profile. Each choice specifies label, zero-based file index and job. The job can specify cell, a window [left, bottom, right, top] in µm, netlist text, subckt and mode (blocks or detail). Keep windows distinct from actual subcells.
6. The browser reads Manhattan GDSII locally. A CLI build embeds complete input streams, including cells outside the current window. Keep user files and their generated pages in a private workspace. Only release approved examples.

Shared modules handle streaming geometry, profiles, connectivity, netlist matching, worker scheduling, GPU batches and the linked schematic. Keep input-specific crops, file paths and study instructions in the collection. Check the saved page in WebGL, including a cut, layer toggle, return to parent and reset.
