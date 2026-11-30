import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { type AnyCircuitElement, pcb_trace } from "circuit-json"
import { joinSignalEscapes } from "../../lib/join-signal-escapes"
import type { SimpleRouteJson, Trace } from "../../lib/types"

export type DdrLengthOnlyPairs = {
  input: SimpleRouteJson
  traces: Trace[]
}

export function loadDdrLengthOnlyPairs(): DdrLengthOnlyPairs {
  const contents = readFileSync(new URL(
    "./ddr-length-only-pairs/input.json.gz", import.meta.url,
  ))
  return JSON.parse(gunzipSync(contents).toString("utf8")) as DdrLengthOnlyPairs
}

/** Use the pipeline's own joiner to draw complete native pad-to-pad paths. */
export function getDdrLengthOnlyPairsCircuit({
  fixture, traces, caption,
}: {
  fixture: DdrLengthOnlyPairs
  traces: Trace[]
  caption: string
}): AnyCircuitElement[] {
  const circuit: AnyCircuitElement[] = JSON.parse(gunzipSync(readFileSync(
    new URL("./ddr-length-only-pairs/pads.circuit.json.gz", import.meta.url),
  )).toString("utf8"))
  const names = new Set(fixture.input.connections.map((connection) => connection.name))
  const supplied = fixture.input.traces ?? []
  const joined = traces.map((trace) => joinSignalEscapes(
    trace, supplied.filter((escape) => escape.connection_name === trace.connection_name),
  ))
  circuit.push(...[...supplied.filter((trace) => !names.has(trace.connection_name!)), ...joined]
    .map((trace) => pcb_trace.parse({...trace, source_trace_id: trace.connection_name})))
  circuit.push({
    type: "pcb_note_text",
    pcb_note_text_id: "routing_status",
    pcb_group_id: "routing_status",
    text: caption,
    anchor_position: {x: 9, y: 9},
    font: "tscircuit2024",
    layer: "top",
    font_size: 0.45,
    anchor_alignment: "center",
  })
  return circuit
}
