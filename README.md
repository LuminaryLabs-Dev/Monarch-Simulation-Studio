# Monarch Simulation Studio

Run a prepared Nexus Sequence, inspect measurements by tick and export JSON. The same code powers GitHub Pages, Electron and local MCP. Files stay on the device.

## Try the workflow

Use Node 24 and `npm ci`. Run `npm start` for Electron or `npm run build` and serve `dist/` over HTTP. For Pages, select GitHub Actions as the Pages source. The deployment workflow tests and builds main before uploading only dist.

Studio starts by running [Prime numbers](examples/prime_number_gen.monarch). In **Create**, choose a project and edit its inputs. Expand Project source to save the edited .monarch file. **Execute** sets the seed and tick count. Run uses the current settings and Replay checks the observation hash. **Data** shows a series selector, values or counts per tick, and paginated records, fields and sources. Export JSON preserves the entire dataset. Reopening a saved run verifies it against the embedded source.

The default sequence generates 100 consecutive integers per tick from 1 to 10,000 inclusive. It emits 1,229 primes. Each row retains its batch tick. Empty batches have no rows and count as zero on the graph. Prime filtering is deterministic and ignores seed.

Choose **watermill.monarch** and click **Run** for 60 ticks at 60 Hz. Inspect Records, choose Replay, then Export JSON. Import the exported JSON to rerun and compare the records and manifest. Open [watermill.monarch](examples/watermill.monarch) to inspect or edit a copy. Change defaults.flow from 12 to 24, open the file and run it again. At the same seed each power reading doubles. This illustrative steady-state model uses water density 1000 kg/m³, head 2 m, gravity 9.81 m/s² and efficiency 0.75. The example samples flow within 5% of its mean.

## Agent contract

A .monarch file is a JSON .nexus Sequence with run and observe metadata. Declare numeric defaults, wire typed steps and publish numbers or numeric arrays. Map each observed output to an entity and unit. Use an integer seed and 1 to 1000 ticks. The runner supplies optional input.tick (frame starting at 1) and input.seed (seed and frame joined by a colon). Nexus prepares the sequence once and runs it after each engine tick. Version 1 operations return value. multiply(a,b) and sample(mean,seed) return numbers. range(start,size,tick) produces up to 1,000 integers starting at start + (tick − 1) × size. filterPrimes(values) accepts integers within ±1,000,000 and returns matching values in order. Runs are limited to 50,000 rows. Sample uses the Nexus scoped random stream. Up to 32 flat steps and 16 observations per tick are supported. Projects are data only.

Launch `node mcp-server.mjs` from the repo with an optional MONARCH_WORKSPACE directory. Call monarch_run with `{"file":"examples/watermill.monarch"}` to receive the dataset without writing files. Other tools list the workspace, inspect projects and summarize JSON. Pages runs locally in the browser and has no server access. JSON, NDJSON and CSV imports also use the shared data core.

Run `npm test` for independent sieve validation, the MCP round trip, replay, flow and seed controls, another factory and invalid inputs. The runtime is pinned to the 0.0.9 branch revision in package.json (upstream package version 0.0.8). Replay compares the observation digest on the same runtime. Hashes track content, not authenticity.

## Procedural buildings

Choose **procedural_buildings.monarch** and **Run**. The [single project](examples/procedural_buildings.monarch) uses one Nexus Sequence containing nine independent typed factories. Each tick creates one seeded set. Scale multiplies dimensions in metres (0.1 to 10), detail ranges from 0 to 2, and each run supports up to 36 meshes. Change a step's bays (2 to 6) or levels (1 to 12) in its config where shown. To use one factory, keep its step and matching entries in outputs and observe.

| Operation | Geometry |
| --- | --- |
| building.pavilion | Posts, deck, slats and benches |
| building.cabin | Gable, porch and chimney |
| building.terrace | Staggered repeating homes and planting |
| building.workshop | Sawtooth roof, clerestories, loading bays and stacks |
| building.apartments | Repeated floors, balconies and service core |
| building.courtyard | Connected wings, central pool and glazed gallery |
| building.station | Tracks, platforms and ribbed vaulted canopy |
| building.tower | Three setbacks, curtain walls and crown |
| building.skybridge | Shared podium, unequal towers and two enclosed bridges |

Use the mesh selector, drag to orbit and scroll or pinch to zoom. Double-click to reset. **Export OBJ** writes the selected model with one-based triangles, named groups, flat shading and vertex RGB (color support varies by reader). **Export JSON** includes every mesh, source, metrics, seed and replay hashes. Meshes use Y up, front +Z, ground Y=0, flat XYZ positions, zero-based triangle indices and material groups with hex colors and start/count in index elements. These exterior assemblies contain intersecting solid parts. They have no interiors or UV textures and are not print-ready solids.

For a local agent, call `monarch_run` on `examples/procedural_buildings.monarch` or call `monarch_mesh_obj` with `{"file":"examples/procedural_buildings.monarch","mesh":"cabin","tick":1}` for OBJ text. Run `npm test` for indexed geometry, replay and export checks.
