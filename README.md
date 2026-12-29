# Monarch Simulation Studio

Run a prepared Nexus Sequence, inspect measurements by tick and export JSON. The same code powers GitHub Pages, Electron and local MCP. Files stay on the device.

## Try the workflow

Use Node 24 and `npm ci`. Run `npm start` for Electron or `npm run build` and serve `dist/` over HTTP. For Pages, select GitHub Actions as the Pages source. The deployment workflow tests and builds main before uploading only dist.

Choose **Run watermill** for 60 ticks at 60 Hz. Inspect Structured data, choose Replay, then Export clean data. Import the exported JSON to rerun and compare the records and manifest. Open [watermill.monarch](examples/watermill.monarch) to inspect or edit a copy. Change defaults.flow from 12 to 24, open the file and run it again. At the same seed each power reading doubles. This illustrative steady-state model uses water density 1000 kg/m³, head 2 m, gravity 9.81 m/s² and efficiency 0.75. The example samples flow within 5% of its mean.

## Agent contract

A .monarch file is a JSON .nexus Sequence with run and observe metadata. Declare numeric defaults, wire typed steps and publish numeric outputs. Map each observed output to an entity and unit. Use an integer seed and 1 to 1000 ticks. The runner supplies optional input.tick (frame starting at 1) and input.seed (seed and frame joined by a colon). Nexus prepares the sequence once and runs it after each engine tick. The allowed version 1 operations are multiply(a,b) and sample(mean,seed), both returning value. Sample uses the Nexus scoped random stream. Up to 32 flat steps and 16 observations per tick are supported. Projects are data only.

Launch `node mcp-server.mjs` from the repo with an optional MONARCH_WORKSPACE directory. Call monarch_run with `{"file":"examples/watermill.monarch"}` to receive the dataset without writing files. Other tools list the workspace, inspect projects and summarize JSON. Pages runs locally in the browser and has no server access. JSON, NDJSON and CSV imports also use the shared data core.

Run `npm test` for the MCP round trip, replay, flow and seed controls, another factory and invalid inputs. The runtime is pinned to the 0.0.9 branch revision in package.json (upstream package version 0.0.8). Replay compares the observation digest on the same runtime. Hashes track content, not authenticity.
