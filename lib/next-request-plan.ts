import type { SimpleRouteJson, Trace } from "./types"

const requestCollections = new Set([
  "obstacles",
  "traces",
  "connections",
  "buses",
  "differentialPairs",
  "pendingRoutingAccess",
])

/** Identifies a routing problem: its rules, pads, supplied copper and the
 * connections to route. Supplied traces count by geometry alone, so labels a
 * caller adds to them (ids, `isFixed`) do not change the key. */
export function getRoutingRequestKey(input: SimpleRouteJson): string {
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
  ])
}

/** A finished route and the search iterations it took. */
export type RoutedRequest = { traces: Trace[]; iterations: number }

// A request that plans the bus after it has already routed that bus on the
// board it returns. Only the latest plan is kept; the request it was made for
// takes it, and any other request leaves it unused.
let nextRequestPlan: ({ key: string } & RoutedRequest) | undefined

/** Keeps `route` as the route of `request`, the next one on this board. */
export function storeNextRequestPlan(
  request: SimpleRouteJson,
  route: RoutedRequest,
): void {
  nextRequestPlan = {
    key: getRoutingRequestKey(request),
    traces: structuredClone(route.traces),
    iterations: route.iterations,
  }
}

/** The route an earlier request planned for exactly this request, if any. */
export function takeNextRequestPlan(
  request: SimpleRouteJson,
): RoutedRequest | undefined {
  if (!nextRequestPlan) return undefined
  if (nextRequestPlan.key !== getRoutingRequestKey(request)) return undefined
  const { traces, iterations } = nextRequestPlan
  nextRequestPlan = undefined
  return { traces, iterations }
}
