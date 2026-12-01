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

function getNextBlockerToKeep(
  candidates: Candidate[],
  triedConstraints: Set<string>,
) {
  for (const candidate of candidates) {
    const blockerIds = candidate.blockers
      .map((trace) => trace.pcb_trace_id)
      .sort()
    for (const blocker of candidate.blockers) {
      const key = JSON.stringify([blockerIds, blocker.pcb_trace_id])
      if (!triedConstraints.has(key)) return { candidate, blocker, key }
    }
  }
}

/** Start with fixed copper, then keep one more intersecting carrier on each
 * retry. Commit a detour only when every displaced carrier also fits. */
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

  const candidates: Candidate[] = []
  const seenRoutes = new Set<string>()
  const triedReplacements = new Set<Trace>()
  const triedConstraints = new Set<string>()
  let proposals = getValidCarriers({
    window,
    seeds,
    copper,
    obstacles: copper.fixed,
  })
  for (let attempt = 0; attempt <= 75; attempt++) {
    for (const trace of proposals) {
      const geometry = JSON.stringify(trace.route)
      if (seenRoutes.has(geometry)) continue
      seenRoutes.add(geometry)
      candidates.push({ trace, blockers: copper.conflicts(trace, incumbents) })
    }
    candidates.sort((a, b) => a.blockers.length - b.blockers.length)
    for (const candidate of candidates) {
      if (candidate.blockers.length > 2) break
      if (triedReplacements.has(candidate.trace)) continue
      triedReplacements.add(candidate.trace)
      const restored = restoreDisplacedCarriers(candidate, group)
      if (restored) return restored
    }
    const next = getNextBlockerToKeep(candidates, triedConstraints)
    if (!next) return
    triedConstraints.add(next.key)
    const released = new Set(next.candidate.blockers)
    released.delete(next.blocker)
    proposals = getValidCarriers({
      window,
      seeds: [next.candidate.trace, ...seeds],
      copper,
      obstacles: [
        ...copper.fixed,
        ...incumbents.filter((trace) => !released.has(trace)),
      ],
    })
  }
}
