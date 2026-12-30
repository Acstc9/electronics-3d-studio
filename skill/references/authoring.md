# Author a lesson

Start with the editable example. Run `node <studio>/scripts/studio.cjs example <new-folder>` to keep the complete parallel-plate model for comparison. At a 0.5 mm gap it reads 1.771 pF. Doubling the gap halves the ideal capacitance.

## Files

- model.json gives the title. Match it in scene.js. controls.html and controls.css extend the single panel. Use unique IDs.
- modules.json lists engine file stems in execution order. The compiler supplies Three.js r160 and viewer.js, then thermal.js if motion.js exists, declared modules, optional motion.js and scene.js. Scripts share a scope. Leave out imports, external resources and inline script tags.
- guide.md contains the numbered walkthrough between the two HTML comments in the sample. Use headings starting with two hash signs, then a blank line and one numbered instruction per line. Include initial settings, what to look at and the causal relationship.
- reuse.json records the final component review. For example, a shared copper material belongs in the engine. The wire radius and the chosen drive frequency belong to the experiment.

## Viewer

Call createViewer(spec) once. Give width, depth, base and top in world coordinates. Y points up. Each layers entry is [id, label, color, tooltip, visible]. baseLayer names the layer that anchors the grid. The full volume uses cut 0. For cutaway models use fullPlan true, cut 50 and a plan palette. Use orbitOnly true for free inspection.

In build(api, front), use api.T, api.materials, api.paint, api.add(layer,mesh,x,y,z), api.box and api.pad. Look at the starter for signatures. The viewer owns geometry cleanup. Use api.retain for persistent meshes. Keep physical state outside build so slicing preserves it. Controls receive setSubtitle, redraw and rows. The range-control module binds a slider with rangeControl(id, update), initializes its track and returns a reset setter. Register input listeners once. Return reset() from controls. For moving scenes set animation true, return advance(dt) and present(camera,state,view,active) from build. Use the viewer time step only. Rate 1 passes 0.25 simulation seconds per wall second by default. Pause freezes motion and still permits probe and voltage updates.

## Reuse

Read the relevant module implementation before using its API. silicon builds a diamond lattice. crystal and carriers handle volumes and particles. terminals handles voltage labels. charge-paths provides paths. poisson and continuity solve semiconductor sections using model-specific boundaries. For a new RF topic choose and test an appropriate electrical model. Check units, signs, limiting cases and the same value across all controls and plots.

For a section solved with electronContinuity, flux.byDepth contains signed contributions to flux.profile[Math.floor((columns-1)/2)] through the middle face in grid depth order. Each contribution already includes its integration weight. Use physical depth for calculations and apply any visual depth magnification only during rendering. A voltage sweep must keep the other terminal voltages fixed.
