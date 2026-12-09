import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { BusLanesPipelineSolver } from "../../lib/bus-lanes-pipeline-solver"
import type { SimpleRouteJson } from "../../lib/types"

test("OrangeCrab coupled matching exhausts later lanes before package finalization", (): void => {
  const input: SimpleRouteJson = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "../fixtures/orangecrab-coupled-matching/input.srj.json.gz",
          import.meta.url,
        ),
      ),
    ).toString(),
  )
  const original = structuredClone(input)
  const solver = new BusLanesPipelineSolver(input, {
    reserveEscapeSites: "auto",
    hasLaterBusRequest: false,
    maxRoutingTimeMs: 120_000,
  })
  solver.solve()
  expect(input.connections).toHaveLength(49)
  expect(input.differentialPairs).toHaveLength(3)
  expect(solver.solved).toBe(false)
  expect(solver.error).toContain(
    "Insufficient tuning clearance for source_trace_52",
  )
  expect(input).toEqual(original)
}, 120_000)
