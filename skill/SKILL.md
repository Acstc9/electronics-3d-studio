---
name: electronics-3d-studio
description: Create or revise an interactive 3D electronics lesson from a description, or turn a hierarchical GDSII layout into a local 3D viewer. Use for an explicit visualization request, including semiconductor physics, fields and circuits. Leave ordinary questions and 2D schematics in their own workflows.
license: MIT
---

# Electronics 3D Studio

Work in the user's requested language. Default to English in the lesson. The installed skill directory contains the engine and scripts. In a source checkout the scripts are one directory above this file. Resolve the script path from this file, then run Node.js 24 from a writable user project. Use a new folder per lesson. Leave the installed tools unchanged.

To verify a new installation, run `node --test tests/*.cjs` from the unpacked skill directory. The tests use a temporary workspace.

## Create with AI

1. Identify the one relationship to demonstrate. Pick an input, units, a visible response and an independent check. Read [authoring](references/authoring.md) before coding and [presentation](references/presentation.md) for the visual standard.
2. Run `node <studio>/scripts/studio.cjs new <folder> "Title"`. This makes an editable starting example. Replace the plate geometry, controls, equations and guide with the requested lesson. Keep the common viewer.
3. Preview with `node <studio>/scripts/studio.cjs preview <folder>`. Inspect index.html and exercise the controls. Give the user control of the camera. Check the initial view, reset, pause, extremes and a narrow screen.
4. Before delivery, review components. Declare dependencies in modules.json. In reuse.json list the shared modules added in this change under promoted, or [] if none, and describe the experiment-specific work under local. Reusable materials, solvers and controls belong in the source Studio engine. In a consumer workspace implement new behavior locally and record a concrete extraction candidate instead of changing the installed package.
5. Run `node <studio>/scripts/studio.cjs build <folder>`, then `node <studio>/scripts/studio.cjs check <folder>`. Verify the model with a numerical check independent of packaging. Deliver the absolute index.html link and a short experiment. Keep outputs local unless publication was requested.

## Inspect a layout

Read [layout support](references/layout.md). Run `node <studio>/scripts/studio.cjs gds <new-folder>` for the included demo, or append a process preset or JSON and one or more GDS files. Navigate the hierarchy before expanding a large design. Check taps, contacts, via transitions and MOS terminals against a matching netlist when available. Keep user layouts local. Report unsupported masks and separate actual footprints from the vertical assumptions.

Use **Cutaway depth** for every physical cut slider. In a basic device keep one continuously biased model. Organize the guide by phenomenon and the controls by terminal, measurement and playback. Preserve layout comparisons.
