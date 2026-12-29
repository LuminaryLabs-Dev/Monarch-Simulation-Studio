# Monarch Simulation Studio

Monarch Simulation Studio is an agent-accessible desktop workspace for authoring Monarch projects and extracting simulation outputs into clean, structured, traceable data.

## V1 scope

- Open and inspect JSON-based `.monarch` project files (the same underlying authoring format as `.nexus`).
- Import JSON and CSV simulation observations.
- Normalize observations into typed records with source provenance.
- Inspect entities, events, measurements, units and time series.
- Review seed and execution metadata when supplied by the project.
- Export normalized datasets and a reproducibility manifest.
- Expose read-only project and dataset tools over MCP for connected agents.

V1 is data-first. It does not claim to be a general-purpose simulation debugger or to implement physics solvers. Simulation execution remains owned by Nexus Engine and its installed factories/providers. The runtime adapter is deliberately isolated so it can be connected to the exact pinned Engine package and factory contracts without duplicating engine behavior.

## Architecture

- Electron main process: secure desktop shell and native file access.
- Renderer: data workspaces, tables, graphs and provenance inspection.
- Shared data layer: parsing, normalization, validation, metrics and export.
- MCP server: read-only agent access to project definitions and extracted results.
- Nexus adapter boundary: integration point for the pinned Nexus Engine runtime and factory execution.

Renderer code has no Node integration. All file access goes through a narrow preload bridge.

## Run

Requires Node.js 20+.

```bash
npm install
npm start
```

## MCP

Run the local read-only MCP server:

```bash
npm run mcp
```

Configure an agent host to launch `node mcp-server.mjs` with this repository as its working directory. V1 tools inspect the current workspace and query imported structured observations. They do not mutate projects or execute arbitrary code.

## Project data

The V1 parser accepts JSON `.monarch` / `.nexus` documents and JSON or CSV observation files. Unknown fields are preserved. Unrecognized schemas are reported rather than silently reinterpreted. No project file is executed as JavaScript.

## Status

V1 foundation. Engine/factory execution, broader schema migration, large-scale streaming ingestion and cross-machine bit-identical numerical replay require separate integration and qualification.
