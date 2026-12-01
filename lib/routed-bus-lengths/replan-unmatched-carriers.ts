import type { Trace } from "../types"
import type { RoutedLengthWindow } from "./get-routed-length-windows"
import { replanCarrierGroup } from "./replan-carrier-group"
import type { RoutedBusCopper } from "./routed-bus-copper"

export function* replanUnmatchedCarriers({
  windows,
  unmatched,
  routes,
  copper,
}: {
  windows: RoutedLengthWindow[]
  unmatched: RoutedLengthWindow[]
  routes: Trace[]
  copper: RoutedBusCopper
}): Generator<void, Trace[]> {
  const current = new Map(routes.map((trace) => [trace.pcb_trace_id, trace]))
  const pending = new Set(unmatched)
  const matched = windows
    .filter((window) => !pending.has(window))
    .map((window) => ({
      window,
      trace: current.get(window.trace.pcb_trace_id)!,
    }))

  for (const window of unmatched) {
    const trace = current.get(window.trace.pcb_trace_id)!
    const replacements = replanCarrierGroup({
      window,
      seeds: [trace, window.trace],
      matched,
      copper,
    })
    if (replacements) {
      for (const replacement of replacements) {
        current.set(replacement.pcb_trace_id, replacement)
        const carrier = matched.find(
          ({ trace }) => trace.pcb_trace_id === replacement.pcb_trace_id,
        )
        if (carrier) carrier.trace = replacement
        else matched.push({ window, trace: replacement })
      }
    }
    yield
  }
  return routes.map((trace) => current.get(trace.pcb_trace_id)!)
}
