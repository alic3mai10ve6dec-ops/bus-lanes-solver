import { initialSignalDogbones } from "./initial-signal-dogbones"
import { distance } from "./geometry"
import { effectiveCarrierLayers } from "./effective-carrier-layers"
import {
  ownedSignalEscapes,
  signalDogboneOptions,
  signalWidth,
} from "./repair-bus-dogbones"
import { isUnroutedComponentPad } from "./is-unrouted-component-pad"
import type {
  Connection,
  Obstacle,
  SimpleRouteJson,
  Terminal,
  Trace,
} from "./types"

/** Reserve every fresh branched terminal together before routing its carriers.
 * Sites remain on the native package grids; all coordinates are board-world mm. */
export function* prepareMultiTerminalFanouts({
  input,
  connections,
}: {
  input: SimpleRouteJson
  connections: Connection[]
}): Generator<
  void,
  { connections: Connection[]; traces: Trace[]; escapes: Trace[] }
> {
  const branched = connections.filter(
    (connection) => connection.pointsToConnect.length > 2,
  )
  if (
    !branched.length ||
    input.traces?.length ||
    branched.some((connection) =>
      connection.pointsToConnect.some(
        (point) => !isUnroutedComponentPad(input, connection, point),
      ),
    )
  )
    return { connections, traces: [], escapes: [] }
  const branchConnectionsByComponentId = new Map<
    NonNullable<Obstacle["componentId"]>,
    Set<Connection["name"]>
  >()
  for (const connection of branched) {
    for (const point of connection.pointsToConnect.slice(2)) {
      const pad = input.obstacles.find((obstacle) =>
        isUnroutedComponentPad(
          { ...input, obstacles: [obstacle] },
          connection,
          point,
        ),
      )
      if (!pad?.componentId) continue
      const owners =
        branchConnectionsByComponentId.get(pad.componentId) ??
        new Set<Connection["name"]>()
      owners.add(connection.name)
      branchConnectionsByComponentId.set(pad.componentId, owners)
    }
  }
  if (
    ![...branchConnectionsByComponentId.values()].some(
      (owners) => owners.size > 1,
    )
  )
    return { connections, traces: [], escapes: [] }
  const targets = new Map<Connection["name"], Terminal["layer"]>(
    connections.map((connection) => {
      const native = new Set(
        connection.pointsToConnect.map((point) => point.layer),
      )
      const allowed = effectiveCarrierLayers(input, connection)
      const layer =
        allowed.find((candidate) => !native.has(candidate)) ?? allowed[0]
      if (!layer) throw Error("No permitted carrier for a branched connection")
      return [connection.name, layer]
    }),
  )
  const request = { ...input, connections }
  const result = initialSignalDogbones(
    request,
    signalDogboneOptions(request, targets),
    0,
  )
  const connectionsByName = new Map<Connection["name"], Connection>(
    connections.map((connection) => [connection.name, connection]),
  )
  const traces = ownedSignalEscapes(request, result.traces).map((trace) => {
    const connection = connectionsByName.get(trace.connection_name!)!
    return {
      ...trace,
      route: trace.route.map((point) => {
        if (point.route_type !== "wire") return point
        return { ...point, width: signalWidth(input, connection) }
      }),
    }
  })
  const preparedByName = new Map<Connection["name"], Connection>()
  for (const connection of result.connections) {
    const original = connectionsByName.get(connection.name)!
    preparedByName.set(connection.name, {
      ...connection,
      pointsToConnect: connection.pointsToConnect.map((point, index) => {
        const escape = traces.find(
          (trace) =>
            trace.connection_name === connection.name &&
            distance(trace.route[0], original.pointsToConnect[index]) < 1e-8,
        )
        const via = escape?.route.find((at) => at.route_type === "via")
        return {
          ...point,
          layer: "layer" in point ? point.layer : targets.get(connection.name)!,
          ...(via?.route_type === "via" ? { layers: via.layers } : {}),
        }
      }),
    } as Connection)
    yield
  }
  const prepared = connections.map(
    (connection) => preparedByName.get(connection.name) ?? connection,
  )
  const escapes = [...traces]
  return { connections: prepared, traces, escapes }
}
