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

const request: SimpleRouteJson = {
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
  traces: [wire("earlier", 0)],
}

test("a planned route is taken once, by the request it was planned for", (): void => {
  const planned = { traces: [wire("next", 2)], iterations: 7 }

  // A different board (other supplied copper) is another routing problem.
  storeNextRequestPlan(request, planned)
  expect(
    takeNextRequestPlan({ ...request, traces: [wire("earlier", 1)] }),
  ).toBeUndefined()

  // Core relabels the copper it hands back and lists the phases still to
  // come; neither changes the problem.
  const relabeled = request.traces!.map((trace) => ({
    ...trace,
    pcb_trace_id: "renamed",
    isFixed: true,
  }))
  expect(
    takeNextRequestPlan({
      ...request,
      traces: relabeled,
      pendingRoutingAccess: [{ connections: [] }],
    }),
  ).toEqual(planned)
  expect(takeNextRequestPlan(request)).toBeUndefined()
})
