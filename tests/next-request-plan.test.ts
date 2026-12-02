import { expect, test } from "bun:test"
import {
  storeNextRequestPlan,
  takeNextRequestPlan,
} from "../lib/next-request-plan"
import type { SimpleRouteJson, Trace } from "../lib/types"

const wire = (name: string, y: number): Trace => ({
  type: "pcb_trace",
  pcb_trace_id: name,
  connection_name: name,
  route: [
    { route_type: "wire", x: 0, y, layer: "top", width: 0.1 },
    { route_type: "wire", x: 5, y, layer: "top", width: 0.1 },
  ],
})

const request = (suppliedY: number): SimpleRouteJson => ({
  layerCount: 2,
  minTraceWidth: 0.1,
  bounds: { minX: -1, maxX: 6, minY: -1, maxY: 3 },
  obstacles: [],
  connections: [
    {
      name: "next",
      pointsToConnect: [
        { x: 0, y: 2, layer: "top" },
        { x: 5, y: 2, layer: "top" },
      ],
    },
  ],
  traces: [wire("earlier", suppliedY)],
})

test("a planned route is taken once, by the request it was planned for", (): void => {
  const options = { smoothTuning: true }
  const boardA = request(0)
  const boardB = request(1)
  const planA = [wire("next", 2)]
  const planB = [wire("next", 2.5)]

  // Two boards routed in turn each keep their own plan.
  storeNextRequestPlan(boardA, options, planA)
  storeNextRequestPlan(boardB, options, planB)

  // Other solver options, or other requests still to come, are another
  // routing problem.
  expect(takeNextRequestPlan(boardA, { smoothTuning: false })).toBeUndefined()
  expect(
    takeNextRequestPlan(
      { ...boardA, pendingRoutingAccess: [{ connections: [] }] },
      options,
    ),
  ).toBeUndefined()

  // Core relabels the copper it hands back, and each request has its own
  // time budget; neither changes the problem.
  const relabeled = boardA.traces!.map((trace) => ({
    ...trace,
    pcb_trace_id: "renamed",
    isFixed: true,
  }))
  expect(
    takeNextRequestPlan(
      { ...boardA, traces: relabeled },
      { ...options, maxRoutingTimeMs: 5_000 },
    ),
  ).toBe(planA)
  expect(takeNextRequestPlan(boardA, options)).toBeUndefined()
  expect(takeNextRequestPlan(boardB, options)).toBe(planB)
})
