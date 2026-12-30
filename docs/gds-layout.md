# GDSII to 3D

<!-- walkthrough -->
## Find the gate contact

1. Choose **Single_gate** and **Top**. A blue POLY1 strip crosses red DIFF. Hide **METAL1** to see five green CONT squares on each side and one at the top of the gate.
2. Choose **3D** and set **Cutaway** to **0%**. Follow the gold gate contact down to the blue gate. The other ten reach the red active regions.
3. Restore **Metal 1**, then choose **Two_fingers**. The two gate contacts share a metal strip. The central active region sits between two gates.
4. Select **Front** and set **Cutaway** to **50%** to compare the two crossings. Return to **Top** to see both gates and the full mask outlines.

## Read your own file

1. Under **Import as**, select **Load map…** to open a compatible JSON profile. The selected map applies to the next import. Studio Demo uses synthetic layer numbers and heights.
2. Click **Open GDS…** or drop a small GDSII file on the page. Choose a cell. The browser reads the file locally.
3. Check the mask colors and contact count in **Top**. Investigate any unmapped layer pairs before interpreting the stack.
<!-- /walkthrough -->

The reader resolves database units, hierarchy, references, arrays, reflection and rotations in 90° steps. It accepts small Manhattan boundaries, boxes and flat or square-ended paths. The per-layer counts describe rectangles after merging. For a single rectangular gate crossing, the dimensions describe channel W and L. Other cells report their mapped mask extent.

The six roles are active silicon, polysilicon, contacts, first metal, implant and body marker. NIMP and WELLBODY are outlines in Top. The profile provides the vertical dimensions in micrometres. The gate oxide is enlarged for visibility. The example assumes one contact level between silicon or poly and the first metal. The viewer infers no net voltages.

The online example uses a generated teaching layout. Its layer numbers and cross section are independent of any production PDK.
