# GDSII to 3D

<!-- walkthrough -->
Open this guide from the GitHub icon above Reset. Drag **Cutaway depth** or click the percentage and press Enter after typing a value.

## Trace a connection

1. Open **CMOS inverter**. Select **Y** on the schematic. MP and MN share a drain net. Turn on **Isolate selection** and choose **Front** to see the two vias and the Metal 2 bridge.
2. Select **A**. Follow the input down to the gate contact. Click **MN** to isolate the lower transistor's gate crossing. Click **B** to find its body connection to VSS.
3. Click **Clear**, choose **Top**, open **Layers** and hide **METAL2**. Pick either drain landing to trace Y again. In 3D, drag **Cutaway depth** to expose the contacts. Reset restores all default layers.

## Enter a cell

1. Choose **Inverter bank**. The block represents a 4 × 3 array. Click the block or its **Inverter** row in **Cells** to open its master.
2. Select **Cells → Up** and **Show detail**. The twelve instances now have separate physical nets. Pick a wire on one inverter. Matching names on other instances do not join them.
3. Scroll to zoom and Shift-drag to pan. Choose **Cells → Show blocks** to return to the overview. **Jump to cell** also opens other masters in the file.

## Compare single gates

1. Select **Single_gate** and **Top**. In **Layers**, hide **METAL1**. Count five green contacts on each side and one above the active region.
2. Choose **Two_fingers** and compare the central diffusion. Switch to **3D** and drag **Cutaway depth** to see where the contacts land.

## Import a layout

1. Click **Open…**. Select a process preset or **Load map…**. Choose **Open GDS…** or drop a file onto the viewer. Select a master under **Cells**.
2. Check the layer names, contact counts and any unmapped pairs. **Link SPICE…** matches a flat MOS subcircuit to the current detail view.
3. Pick a MOS in **Circuit**. The four terminal buttons select physical nets. Selecting a wire lists the attached MOS pins. A match labels the nodes with names from the netlist.
<!-- /walkthrough -->

## Geometry

The reader uses GDSII database units. It accepts Manhattan boundaries, boxes, flush and square-ended paths, SREF and AREF, relative 90° rotations, magnification and reflection. Layer counts in Layers describe pieces after union and device partition. Counts in Cells describe source shapes before merging. A window clips connections at its edges. Opening a child uses its native coordinates. Check the parent in detail to include routing outside the child.

A process profile maps layer/datatype pairs to roles. The active surface defines zero height in µm. Junction depth, isolation, substrate and the enlarged gate oxide are display parameters. Top uses mask colors. Gold contact columns distinguish vertical landings in 3D. See [the example profile](../examples/process.json).

- The required keys are sd, gate, via, metal, implant and wellbody. Add well, pwell, pimp, tap and additional routing layers as needed.
- Each levels row names the conductor, its display name, the cut below it and its lower and upper heights in µm. The optional LI level uses via below and mcon above. Direct stacks use via under Metal 1. Higher levels use v1 below m2 and so on through v6 below m7.
- The optional landings object can narrow the allowed lower materials per cut. For example, `{"via":["sd","tap"]}` excludes poly contacts. Colors use pairs of 3D and Top hex values such as `{"metal":["#06ddea","#00e6e6"]}` in the colors object. The labels object maps text layer pairs to conductors.
- SKY130A covers LI and Metal 1 through 5. The stack follows the [ADC cross section](https://github.com/Arcadia-1/tt-vco-adc/blob/238a0b2859ed79e4d715a2f8213fe9b6c357bdf5/design/scripts/export_layout3d.py). The separate plate landing uses CAPM. The [SkyWater mask reference](https://skywater-pdk.readthedocs.io/en/main/rules/layers.html) lists the layer purposes.
- The [IHP Open PDK](https://github.com/TinyTapeout/IHP-Open-PDK/tree/04d45a1494e8f6d3337971e7105ee6b456ad9d38) supplies the layer maps and KLayout BEOL tables. SG13G2 has five routing metals plus two top metals. SG13CMOS5L has four plus one.

## Circuit interpretation

The extractor divides active at poly crossings. It traces touching regions on each conductor and positive-area overlaps through each eligible cut. A unique tap net supplies the body connection for a substrate or well. Missing or conflicting body ties stay unresolved. Parallel fingers with the same type, length, gate, body and unordered diffusion nets share a device. W is the sum of their widths. L follows the channel direction.

A rail tie can identify the source. Without a reliable orientation, the viewer marks the two diffusion ends as reversible. A unique reference match assigns D and S. SPICE and CDL imports accept flat MOS instances in D G S B order, common NMOS and PMOS model names, numeric dimensions and multiplicity. Use a matching subcircuit name for a multi-cell library. Matching checks connectivity, available dimensions and labels for up to 96 MOS groups. Ambiguous, open and contradictory matches retain the previous view. The viewer draws an inverter, a five-transistor OTA or an individual device and its connected pins. This check does not perform foundry LVS.

## Large layouts and offline use

Opening a file runs the parser and connectivity search in a web worker. The viewer retains three recent libraries, limits cached detail views, batches geometry by layer and rejects off-screen tiles. A single block can represent an entire array. Above 350,000 mapped shapes or 120,000 instances a hierarchy opens as blocks. The file limit is 96 MiB. Very large flattened cells may exceed the geometry budget. Enter a smaller cell in that case.

Browser imports stay in memory. A generated offline HTML page includes each input stream. Use the included synthetic samples for public examples. The optional `gds/verify.py` in the source repository compares compact fixtures with KLayout by taking the symmetric difference of each mask.
