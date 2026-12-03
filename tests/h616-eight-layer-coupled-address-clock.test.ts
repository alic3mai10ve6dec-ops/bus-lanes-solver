import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import type { AnyCircuitElement } from "circuit-json"
import {
  BusLanesPipelineSolver,
  type Connection,
  type SimpleRouteJson,
} from "../lib"
import { expectEightLayerDdrSnapshot } from "./fixtures/expect-eight-layer-ddr-snapshot"

test("reproduces H616 address and control lanes failing around a coupled clock pair", async (): Promise<void> => {
  const { input, fixedConnections, circuit } = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/h616-eight-layer-coupled-address-clock.json.gz",
          import.meta.url,
        ),
      ),
    ).toString("utf8"),
  ) as {
    input: SimpleRouteJson
    fixedConnections: Connection[]
    circuit: AnyCircuitElement[]
  }
  const original = structuredClone(input)
  const solver = new BusLanesPipelineSolver(input)
  solver.solve()
  expect(input).toEqual(original)
  expect(input.connections).toHaveLength(31)
  expect(fixedConnections).toHaveLength(22)
  expect(solver.solved).toBe(false)
  expect(String(solver.error)).toContain("ran out of iterations")

  // The failed baseline shows the native pads and the data bytes routed
  // before this phase, and no candidate copper.
  await expectEightLayerDdrSnapshot({
    circuit,
    traces: input.traces!,
    notes: [
      "FAILED: 0/31 address, control and clock lanes accepted: ran out of iterations",
      "Clock pair must leave at most 7.5 mm uncoupled",
    ],
    testPath: import.meta.path,
    // The address lanes run below the pad rows the data bytes use.
    viewport: { minX: -16, maxX: 6, minY: 2, maxY: 21 },
  })
}, 3_600_000)
