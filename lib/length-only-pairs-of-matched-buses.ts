import type { ConnectionName, SimpleRouteJson } from "./types"

type DifferentialPair = NonNullable<
  SimpleRouteJson["differentialPairs"]
>[number]

/**
 * Pairs declared by length only (no trace gap, no uncoupled-length limit)
 * whose lanes belong to a bus with a skew bound. Such a pair has no coupled
 * polygon, yet its two lanes are tuned with the bus.
 */
export function getLengthOnlyPairsOfMatchedBuses(
  input: SimpleRouteJson,
): DifferentialPair[] {
  return (input.differentialPairs ?? []).filter(
    (pair) =>
      pair.traceGap === undefined &&
      pair.maxUncoupledLength === undefined &&
      (input.buses ?? []).some(
        (bus) =>
          bus.maxLengthSkew !== undefined &&
          pair.connectionNames.some((name: ConnectionName) =>
            bus.connectionNames.includes(name),
          ),
      ),
  )
}
