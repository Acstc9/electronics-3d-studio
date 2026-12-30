# Electronics 3D Studio

Studio owns engine/, templates/, the portable skill, GDSII reader and process schema. The [3D Silicon repository](https://github.com/Acstc9/3d-silicon) owns the device lessons. Build with Node.js 24. See skill/references/ for presentation, authoring and layout conventions.

## Decide what to share

Before and after a new lesson or a substantial revision, check for a reusable material, geometry helper, probe, control, solver or motion rule. Keep the experiment, chosen parameters and explanation in the lesson. Give shared pieces small APIs with explicit units and tests. For example a copper finish can be shared while a particular conductor and drive frequency stay with the experiment.

1. Make the reusable change in engine/ and test it with a consumer. Update the skill references when adding a new API. Update modules.json in load order and record the decision in reuse.json. Leave promoted empty when no new component was added.
2. Run `node --test tests/*.cjs` and `node scripts/build.cjs`. Unzip dist/electronics-3d-studio.zip in a fresh directory and run the example and gds commands from there. Check the visible readouts, guide, reset and narrow screen in a WebGL browser.
3. Sync a companion checkout with `node scripts/sync.cjs /path/to/3d-silicon` and repeat with `--check`. The course carries a locked snapshot for offline use. Its version names the release that supplied the pinned renderer. Packaging changes leave that pin in place. Run its tests and build checks before releasing either change.
4. Publish the reviewed Studio site from website/public and attach the matching zip to a tagged release when authorized. The verification workflow builds without publishing. Changes to the course have a separate release path.

Use synthetic fixtures for public examples. Keep user layouts, process files and derived exports outside the repository. Retain both license notices. For a release review the archive contents and check the live files against the build.
