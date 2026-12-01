import "./fixtures/pcb-snapshot"
import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { type AnyCircuitElement, pcb_trace, pcb_via } from "circuit-json"
import { BusLanesPipelineSolver, type SimpleRouteJson } from "../lib"
import { checkSignalSelfShorts } from "../scripts/check-signal-self-shorts"
import { expectCompletedRouting } from "./fixtures/expect-completed-routing"

test.failing("keeps the OrangeCrab clock lanes clear of their own via lands beside reserved via sites", async () => {
  // Core's input for the OrangeCrab clock pair, with the five via sites it
  // reserves for pads that later phases still route.
  const { input, circuit } = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/orangecrab-clock-reserved-vias.json.gz",
          import.meta.url,
        ),
      ),
    ).toString("utf8"),
  ) as { input: SimpleRouteJson; circuit: AnyCircuitElement[] }
  const original = structuredClone(input)
  const solver = new BusLanesPipelineSolver(input)
  solver.solve()
  expect(input).toEqual(original)
  expectCompletedRouting(solver, original)
  const selfShorts = checkSignalSelfShorts(original, solver.traces)

  circuit.push(...solver.traces.map((trace) => pcb_trace.parse(trace)))
  for (const trace of solver.traces)
    for (const [index, point] of trace.route.entries())
      if (point.route_type === "via")
        circuit.push(
          pcb_via.parse({
            type: "pcb_via",
            pcb_via_id: `${trace.pcb_trace_id}_via_${index}`,
            pcb_trace_id: trace.pcb_trace_id,
            x: point.x,
            y: point.y,
            outer_diameter: point.via_diameter,
            hole_diameter: point.via_hole_diameter,
            layers: point.layers ?? [point.from_layer, point.to_layer],
          }),
        )
  circuit.push({
    type: "pcb_note_text",
    pcb_note_text_id: "routing_status",
    pcb_group_id: "routing_status",
    text:
      selfShorts.length === 0
        ? "2/2 clock lanes routed and matched; DRC passed; no lane passes its own via"
        : `Routed and matched, but ${selfShorts.length} lane passes within reach of its own via land`,
    anchor_position: { x: 8, y: 9.5 },
    font: "tscircuit2024",
    layer: "top",
    font_size: 0.45,
    anchor_alignment: "center",
  })
  await expect(circuit).toMatchPcbSnapshot({
    testPath: import.meta.path,
    svgOptions: {
      backgroundColor: "white",
      width: 1400,
      height: 1000,
      viewport: { minX: -7, minY: -8.5, maxX: 23, maxY: 10.5 },
      shouldDrawErrors: false,
      shouldDrawRatsNest: false,
    },
  })
  expect(selfShorts).toEqual([])
})
