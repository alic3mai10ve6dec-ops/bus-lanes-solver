import type { Trace } from "../types"
import type { RoutedLengthWindow } from "./get-routed-length-windows"
import type { RoutedBusCopper } from "./routed-bus-copper"

export type MatchedCarrier = { window: RoutedLengthWindow; trace: Trace }

type CarrierGroup = {
  window: RoutedLengthWindow
  seeds: Trace[]
  matched: MatchedCarrier[]
  copper: RoutedBusCopper
}
type Candidate = { trace: Trace; blockers: Trace[] }

function* getValidCarriers({
  window,
  seeds,
  copper,
  obstacles,
}: Pick<CarrierGroup, "window" | "seeds" | "copper"> & { obstacles: Trace[] }) {
  for (const seed of new Set(seeds)) {
    const nominal = copper.prepareNominal(seed)
    if (
      copper.isValidCarrier(window, nominal) &&
      !copper.hasConflict(nominal, obstacles)
    ) {
      yield nominal
    }
    for (const refine of [false, true]) {
      const planned = copper.plan(window, { trace: seed, obstacles, refine })
      if (!planned) continue
      const trace = copper.prepareNominal(planned)
      if (
        copper.isValidCarrier(window, trace) &&
        !copper.hasConflict(trace, obstacles)
      ) {
        yield trace
      }
    }
  }
}

function restoreDisplacedCarriers(candidate: Candidate, group: CarrierGroup) {
  const { copper, matched } = group
  const displaced = new Set(candidate.blockers)
  const obstacles = [
    ...copper.fixed,
    candidate.trace,
    ...matched
      .map(({ trace }) => trace)
      .filter((trace) => !displaced.has(trace)),
  ]
  const replacements = [candidate.trace]
  for (const { window, trace } of matched) {
    if (!displaced.has(trace)) continue
    const replacement = getValidCarriers({
      window,
      seeds: [trace, window.trace],
      copper,
      obstacles,
    }).next().value
    if (!replacement) return
    replacements.push(replacement)
    obstacles.push(replacement)
  }
  return replacements
}

/** Replan a carrier with progressively fewer displaced neighbours. A repair is
 * complete only after every displaced carrier clears the accepted copper. */
export function replanCarrierGroup(group: CarrierGroup): Trace[] | undefined {
  const { window, seeds, matched, copper } = group
  const incumbents = matched.map(({ trace }) => trace)
  const direct = getValidCarriers({
    window,
    seeds,
    copper,
    obstacles: [...copper.fixed, ...incumbents],
  }).next().value
  if (direct) return [direct]

  const visitedRoutes = new Set<string>()
  const visitedConstraints = new Set<string>()

  function search(
    proposals: Generator<Trace>,
    maxBlockers: number,
  ): Trace[] | undefined {
    const candidates: Candidate[] = []
    for (const trace of proposals) {
      const geometry = JSON.stringify(trace.route)
      if (visitedRoutes.has(geometry)) continue
      const blockers = copper.conflicts(trace, incumbents)
      if (blockers.length > maxBlockers) continue
      visitedRoutes.add(geometry)
      candidates.push({ trace, blockers })
    }
    candidates.sort((a, b) => a.blockers.length - b.blockers.length)
    for (const candidate of candidates) {
      if (candidate.blockers.length > 2) break
      const restored = restoreDisplacedCarriers(candidate, group)
      if (restored) return restored
    }
    for (const candidate of candidates) {
      for (const blocker of candidate.blockers) {
        const released = candidate.blockers.filter((trace) => trace !== blocker)
        const key = JSON.stringify(
          released.map((trace) => trace.pcb_trace_id).sort(),
        )
        if (visitedConstraints.has(key)) continue
        visitedConstraints.add(key)
        const next = getValidCarriers({
          window,
          seeds: [candidate.trace],
          copper,
          obstacles: [
            ...copper.fixed,
            ...incumbents.filter((trace) => !released.includes(trace)),
          ],
        })
        const repair = search(next, released.length)
        if (repair) return repair
      }
    }
  }

  return search(
    getValidCarriers({ window, seeds, copper, obstacles: copper.fixed }),
    incumbents.length,
  )
}
