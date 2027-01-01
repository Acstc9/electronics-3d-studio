# Author a lesson

Start with the editable example. Run `node <studio>/scripts/studio.cjs example <new-folder>` to keep the complete parallel-plate model for comparison. At a 0.5 mm gap it reads 1.771 pF. Doubling the gap halves the ideal capacitance.

## Files

- model.json gives the title. Match it in scene.js. controls.html and controls.css extend the single panel. Use unique IDs.
- modules.json lists engine file stems in execution order. The compiler supplies Three.js r160 and viewer.js, then thermal.js if motion.js exists, declared modules, optional motion.js and scene.js. Scripts share a scope. Leave out imports, external resources and inline script tags.
- guide.md contains the numbered walkthrough between the two HTML comments in the sample. Use headings starting with two hash signs, then a blank line and one numbered instruction per line. Include initial settings, what to look at and the causal relationship.
- reuse.json records the final component review. For example, a shared copper material belongs in the engine. The wire radius and the chosen drive frequency belong to the experiment.

## Connect your agent

The shared viewer builds the prompt automatically. For a published lesson, put `"lessonLinks": {"model": "https://example.org/plates/", "guide": "https://example.org/docs/plates.md"}` in model.json with your own public URLs. Use the interactive page and the matching Markdown guide. The three course libraries supply both from the catalog.

For an offline lesson without public links, the prompt includes the numbered walkthrough from guide.md. Check the preview before sharing it. No API key or agent connection is needed. This control ships with the guide, so it needs no entry in modules.json.

## Viewer

Call createViewer(spec) once. Give width, depth, base and top in world coordinates. Y points up. Each layers entry is [id, label, color, tooltip, visible]. baseLayer names the layer that anchors the grid. The full volume uses cut 0. For cutaway models use fullPlan true, cut 50 and a plan palette. Use orbitOnly true for free inspection.

In build(api, front), use api.T, api.materials, api.paint, api.add(layer,mesh,x,y,z), api.box and api.pad. Look at the starter for signatures. The viewer owns geometry cleanup. Use api.retain for persistent meshes. Keep physical state outside build so slicing preserves it. Controls receive setSubtitle, redraw and rows. The range-control module binds a slider with rangeControl(id, update), initializes its track and returns a reset setter. Register input listeners once. Return reset() from controls. For moving scenes set animation true, return advance(dt) and present(camera,state,view,active) from build. Use the viewer time step only. Rate 1 passes 0.25 simulation seconds per wall second by default. Pause freezes motion and still permits probe and voltage updates.

## Reuse

Read the relevant module implementation before using its API. silicon builds a diamond lattice. crystal and carriers handle volumes and particles. terminals handles voltage labels. charge-paths provides paths. poisson and continuity solve semiconductor sections using model-specific boundaries. For a new RF topic choose and test an appropriate electrical model. Check units, signs, limiting cases and the same value across all controls and plots.

For a section solved with electronContinuity, flux.byDepth contains signed contributions to flux.profile[Math.floor((columns-1)/2)] through the middle face in grid depth order. Each contribution already includes its integration weight. Use physical depth for calculations and apply any visual depth magnification only during rendering. A voltage sweep must keep the other terminal voltages fixed.

## Geometry and measurement controls

For a continuously adjustable range, pair the slider with a text editor and declare editable-range in modules.json. For a finite list of characterized sizes, supply physical values in ascending order. The slider then uses indices, while the text field and accessible value stay in physical units. For example, a width control can bind as follows.

```js
const showWidth = editableRange(slider, editor, {
  unit: 'µm', values: [2, 3, 4],
  commit(width) {
    device = makeDevice(width);
    showWidth(width);
    rebuild();
  }
});
showWidth(device.width);
```

The controls callback receives rebuild. Call it when replacing geometry and its particle or field buffers. The viewer clears retained resources on the next frame, calls dispose on retained values that define it and preserves the user's camera, layers, cut and playback state. Keep controls registered once. Ordinary probes and scalar changes use redraw.

## Characteristic plots

Declare `characteristic` in modules.json. Use a separate key per independent variable and disjoint sweep interval. Replace a trace when its fixed parameters change. A pinned trace keeps its samples by reference. Store physical units in the data, even when the screen uses prefixes. This example assumes one voltage axis and uses the viewer's clock.

```js
const chart = characteristicControls({
  pin, scale, cycle, read: () => voltage, write: setVoltage,
  setPlaying, changed: redraw
})
const {ref, log} = chart.select('V', trace, {allowLog: true})
const lines = ref ? [ref, trace] : [trace]
const limits = characteristicScale(lines.flatMap(line => line.points.map(p => p[1])), log)
const y = value => bottom - height * limits.normalized(value)
for (const line of lines) {
  ctx.setLineDash(line === trace ? [] : [5, 4])
  characteristicPath(ctx, line.points, x, y, log)
}
```

Each trace supplies `lo`, `hi` and the samples `[x, y]`. In each frame call `chart.advance(dt)` from the simulation clock. Use `chart.seek(fraction)` for a pointer drag, `chart.hold()` for manual edits, and `chart.reset()` on Reset. Re-select on each plot change. Pass a null trace to deactivate the sweep on a spatial profile. For a single curve without an independent comparison parameter, omit the Pin button and set `allowPin: false`. Keep signed values on the linear axis. A logarithmic magnitude path breaks at zero and every change of sign.
