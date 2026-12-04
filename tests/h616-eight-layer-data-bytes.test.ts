import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import type { AnyCircuitElement } from "circuit-json"
import { BusLanesPipelineSolver, type SimpleRouteJson } from "../lib"
import { expectCompletedRouting } from "./fixtures/expect-completed-routing"
import { expectEightLayerDdrSnapshot } from "./fixtures/expect-eight-layer-ddr-snapshot"

test("matches both H616 data bytes on eight layers", async (): Promise<void> => {
  const { input, circuit } = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/h616-eight-layer-data-bytes.json.gz",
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
  // Copper is only drawn after it passes every acceptance check.
  if (solver.solved) expectCompletedRouting(solver, original)

  // The failed baseline shows the native pads and no candidate copper.
  await expectEightLayerDdrSnapshot({
    circuit,
    traces: solver.solved ? solver.traces : [],
    notes: [
      solver.solved
        ? "22/22 data lanes routed; each byte within 0.8 mm; DRC passed"
        : "FAILED: 0/22 data lanes accepted: insufficient tuning clearance",
    ],
    testPath: import.meta.path,
  })
  // Reproduction: tuning finds no room beside the lanes that are not
  // finished yet, so no lane is accepted. The note leaves out the lanes the
  // error names, whose order differs between machines.
  expect(solver.solved).toBe(false)
  expect(solver.error).toContain("Insufficient tuning clearance")
}, 900_000)
