import type { SimpleRouteJson, Trace } from "./types"

const requestCollections = new Set([
  "obstacles",
  "traces",
  "connections",
  "buses",
  "differentialPairs",
  "pendingRoutingAccess",
])

/** Identifies a routing problem: its rules, pads, supplied copper, the
 * connections to route, the requests still to come and the solver options.
 * Supplied traces count by geometry alone, so labels a caller adds to them
 * (ids, `isFixed`) do not change the key. The time budget is not part of the
 * problem. */
function getRoutingRequestKey(input: SimpleRouteJson, options: object): string {
  const suppliedRoutes = (input.traces ?? [])
    .map((trace) => JSON.stringify(trace.route))
    .sort()
  return JSON.stringify([
    Object.entries(input).filter(([name]) => !requestCollections.has(name)),
    input.obstacles,
    suppliedRoutes,
    input.connections,
    input.buses ?? [],
    input.differentialPairs ?? [],
    input.pendingRoutingAccess ?? [],
    { ...options, maxRoutingTimeMs: undefined },
  ])
}

/** A caller that routes several boards in turn has one plan waiting per
 * board. Older plans are dropped first once this many wait. */
const MAX_WAITING_PLANS = 16

// A request that plans the bus after it has already routed that bus on the
// board it returns. The plan waits here for the request it was made for.
const nextRequestPlans = new Map<string, Trace[]>()

/** Keeps `traces` as the route of `request`, the next one on its board. */
export function storeNextRequestPlan(
  request: SimpleRouteJson,
  options: object,
  traces: Trace[],
): void {
  const key = getRoutingRequestKey(request, options)
  nextRequestPlans.delete(key)
  nextRequestPlans.set(key, traces)
  for (const oldest of nextRequestPlans.keys()) {
    if (nextRequestPlans.size <= MAX_WAITING_PLANS) break
    nextRequestPlans.delete(oldest)
  }
}

/** The route an earlier request planned for exactly this request, if any. */
export function takeNextRequestPlan(
  request: SimpleRouteJson,
  options: object,
): Trace[] | undefined {
  if (!nextRequestPlans.size) return undefined
  const key = getRoutingRequestKey(request, options)
  const traces = nextRequestPlans.get(key)
  nextRequestPlans.delete(key)
  return traces
}
