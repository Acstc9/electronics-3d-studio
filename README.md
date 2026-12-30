# Electronics 3D Studio

[Studio](https://studio.linearili.com/) · [Get the Codex skill](https://studio.linearili.com/electronics-3d-studio.zip) · [Open GDSII to 3D](https://studio.linearili.com/gds/) · [Try Parallel Plates](https://studio.linearili.com/plates/)

Build an interactive electronics lesson with a coding assistant, or inspect a layout directly in the browser. Both paths use the same Three.js viewer. The standalone HTML exports contain the model, documentation and renderer.

## Create with AI

Install Node.js 24. Unzip the [release](https://github.com/Acstc9/electronics-3d-studio/releases) into the project where you want to create a model. The skill file should be at `.agents/skills/electronics-3d-studio/SKILL.md`. The extracted folder includes its own checks. Run `node --test tests/*.cjs` from that folder to verify the installation. Open your project in a new Codex chat.

> Use $electronics-3d-studio to show two parallel 10 mm square plates in air. Add a spacing control and a capacitance readout. Include a short experiment and return a standalone HTML file.

Open the result. Double the gap from 0.50 to 1.00 mm. With fringing neglected the capacitance falls from 1.771 to 0.885 pF.

## Use a checkout directly

Run these commands from the repository root. The first two make offline examples. The last starts an editable lesson. No npm download is required.

```sh
node scripts/studio.cjs example ../plates
node scripts/studio.cjs gds ../layout
node scripts/studio.cjs new ../lesson "My experiment"
```

Open index.html in each folder. Replace the starter scene, controls and guide as described in [Authoring](skill/references/authoring.md). During iteration use `node scripts/studio.cjs preview ../lesson`. Record the component review in reuse.json, run `node scripts/studio.cjs build ../lesson`, then `node scripts/studio.cjs check ../lesson`.

## Inspect a layout

In the [browser viewer](https://studio.linearili.com/gds/), choose **Top**, hide **METAL1** and compare the eleven contacts in Single_gate with the seventeen in Two_fingers. Your import is read on your machine. To generate an HTML file containing your own layout, run the following with your own inputs.

```sh
node scripts/studio.cjs gds ../device /path/to/process.json /path/to/device.gds
```

The [example profile](examples/process.json) uses synthetic layers and heights. This version handles small rectilinear layouts with six mask roles through Metal 1. Read the [geometry guide](docs/gds-layout.md) before mapping another process. An offline export includes its input geometry.

## Develop

Run `node --test tests/*.cjs` and `node scripts/build.cjs` with Node.js 24 and the zip utility. The build creates the portable skill and offline pages under dist and the static site under website/public. See [AGENTS.md](AGENTS.md) for the shared engine workflow. [3D Silicon](https://github.com/Acstc9/3d-silicon) is the companion library of device and layout lessons.

Studio is available under the [MIT license](LICENSE). The included [Three.js r160](engine/vendor/three-r160/LICENSE.txt) retains its own MIT notice.
