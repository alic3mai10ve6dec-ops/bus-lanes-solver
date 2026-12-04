import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import type { AnyCircuitElement } from "circuit-json"
import { BusLanesPipelineSolver, type SimpleRouteJson } from "../lib"
import { expectEightLayerDdrSnapshot } from "./fixtures/expect-eight-layer-ddr-snapshot"

test("reproduces H616 strobe pairs routed apart beyond their uncoupled budget", async (): Promise<void> => {
  const { input, circuit } = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/h616-eight-layer-coupled-data-bytes.json.gz",
          import.meta.url,
        ),
      ),
    ).toString("utf8"),
  ) as { input: SimpleRouteJson; circuit: AnyCircuitElement[] }
  const original = structuredClone(input)
  const solver = new BusLanesPipelineSolver(input)
  solver.solve()
  expect(input).toEqual(original)
  expect(input.connections).toHaveLength(22)
  // The routed strobe pairs leave more than 7.5 mm uncoupled, so the final
  // check rejects the whole phase.
  expect(solver.solved).toBe(false)
  expect(String(solver.error)).toContain(
    "Final pair spacing or uncoupled length violation",
  )

  // The failed baseline shows the native pads and no candidate copper.
  await expectEightLayerDdrSnapshot({
    circuit,
    traces: [],
    notes: [
      "FAILED: 0/22 data lanes accepted: final pair spacing or uncoupled length violation",
      "DQS pairs must leave at most 7.5 mm uncoupled",
    ],
    testPath: import.meta.path,
    viewport: { minX: -16, maxX: 6, minY: 8, maxY: 21 },
  })
}, 900_000)
