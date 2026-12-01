import { getCopperLayerNames } from "@tscircuit/fanout-solver"
import { getConnectedPadGroups } from "./connected-pad-groups"
import {
  expandedSignalSites,
  MAX_SITE_SURFACE_LENGTH,
} from "./expanded-signal-sites"
import { getPadEscape } from "./pad-escape"
import type {
  Connection,
  Obstacle,
  Point,
  SimpleRouteJson,
  Terminal,
  Trace,
} from "./types"
import {
  type Copper,
  clearanceToCopper,
  fixedCopper,
  routeCopper,
} from "./vector-scene"

type PortPad = Obstacle & { circuitJsonMetadata?: { pcb_port_id?: string } }

/** A pad of a net that no connection or supplied trace in this request owns:
 * a later request still has to escape from it. */
export type PendingPad = { pad: Obstacle; port: string; owners: string[] }

/** Pads of nets that join at least two native ports but that this request
 * neither routes nor receives as supplied copper. */
export function getPendingPads(input: SimpleRouteJson): PendingPad[] {
  const assigned = new Set([
    ...input.connections.flatMap((connection) => [
      connection.name,
      connection.source_trace_id,
      ...connection.pointsToConnect.flatMap((point) => [
        point.pointId,
        point.pcb_port_id,
      ]),
    ]),
    ...(input.traces ?? []).flatMap((trace) => [
      trace.connection_name,
      trace.source_trace_id,
    ]),
  ])
  const result: PendingPad[] = []
  for (const group of getConnectedPadGroups(
    input.obstacles.filter((pad) => pad.componentId),
  )) {
    if (group.size < 2) continue
    const owners = [...new Set([...group].flatMap((pad) => pad.connectedTo))]
    if (owners.some((owner) => assigned.has(owner))) continue
    const pads = [...group].flatMap((pad) => {
      const port = (pad as PortPad).circuitJsonMetadata?.pcb_port_id
      return port ? [{ pad, port, owners }] : []
    })
    if (new Set(pads.map((p) => p.port)).size >= 2) result.push(...pads)
  }
  return result
}

/** One expanded site as copper: its surface escape and its via. */
type Site = Copper[]

// Sites beside the native pads alone depend only on the pads and the design
// rules, so one board computes each pad once however its requests are spread:
// every request on a board repeats the same pads in a new array.
const boardKeys = new WeakMap<object, string>()
let boardSites: { board: string; sites: Map<string, Site[]> } | undefined
const requestCollections = new Set([
  "obstacles",
  "traces",
  "connections",
  "buses",
  "differentialPairs",
  "pendingRoutingAccess",
])

/** Via sites of one pending pad beside the native pads, from the solver's own
 * expanded signal site generator. Copper is checked against them separately. */
function pendingViaSites(
  input: SimpleRouteJson,
  rules: string,
  pending: PendingPad,
): Site[] {
  const board =
    boardKeys.get(input.obstacles) ?? JSON.stringify(input.obstacles)
  boardKeys.set(input.obstacles, board)
  if (boardSites?.board !== board) boardSites = { board, sites: new Map() }
  const cache = boardSites.sites
  const key = `${rules}|${pending.port}`
  const cached = cache.get(key)
  if (cached) return cached
  const { pad, port } = pending
  const point: Terminal = {
    x: pad.center.x,
    y: pad.center.y,
    layer: pad.layers[0],
    layers: pad.layers,
    pcb_port_id: port,
  }
  const connection = { name: port, pointsToConnect: [point, point] }
  const search = expandedSignalSites({
    input: { ...input, connections: [connection], traces: [] },
    connection,
    targetLayer: getCopperLayerNames(input.layerCount).at(-1)!,
  })
  let step = search.next()
  while (!step.done) step = search.next()
  const result = step.value[0].map((site) =>
    fixedCopper({ ...input, obstacles: [], traces: [site.escape] }),
  )
  cache.set(key, result)
  return result
}

/** Tuning is optional copper: it may use a pending pad's via sites only while
 * that pad keeps at least one. A site counts while neither the supplied copper
 * nor `traces` blocks it. Board coordinates in mm, +X right, +Y up. */
export function createPendingViaSiteGuard(
  input: SimpleRouteJson,
  traces: Trace[],
): (path: Point[], layer: string, width: number) => boolean {
  const targetLayer = getCopperLayerNames(input.layerCount).at(-1)!
  const clearance =
    input.minTraceToPadEdgeClearance ?? input.defaultObstacleMargin ?? 0.075
  const blocks = (site: Site, copper: Copper[]): boolean =>
    site.some((part) =>
      copper.some(
        (c) =>
          c.layer === part.layer &&
          clearanceToCopper(part.a, part.b, c) - part.radius < clearance,
      ),
    )
  // Most banks are rejected by cheaper checks first: prepare on first use.
  let prepared:
    | { pending: PendingPad[]; rules: string; placed: Copper[] }
    | undefined
  const openSites = new Map<PendingPad, Site[]>()
  return (path, layer, width) => {
    prepared ??= {
      pending: getPendingPads(input).filter(
        (p) => !p.pad.layers.includes(targetLayer),
      ),
      rules: JSON.stringify(
        Object.entries(input).filter(([name]) => !requestCollections.has(name)),
      ),
      placed: fixedCopper({
        ...input,
        obstacles: [],
        traces: [...(input.traces ?? []), ...traces],
      }),
    }
    const { pending, rules, placed } = prepared
    const bank = routeCopper({
      type: "pcb_trace",
      pcb_trace_id: "pending_via_site_bank",
      route: path.map((p) => ({
        ...p,
        route_type: "wire" as const,
        layer,
        width,
      })),
    })
    // A site's via and escape stay within MAX_SITE_SURFACE_LENGTH of its pad,
    // so copper farther than that plus a via and clearance cannot block it.
    const reach =
      MAX_SITE_SURFACE_LENGTH + (input.minViaPadDiameter ?? 0.3) / 2 + clearance
    const near = (p: PendingPad, c: Copper): boolean =>
      clearanceToCopper(p.pad.center, p.pad.center, c) < reach
    return pending.every((p) => {
      if (!bank.some((c) => near(p, c))) return true
      let open = openSites.get(p)
      if (!open) {
        const nearby = placed.filter((c) => near(p, c))
        open = pendingViaSites(input, rules, p).filter(
          (site) => !blocks(site, nearby),
        )
        openSites.set(p, open)
      }
      return !open.length || open.some((site) => !blocks(site, bank))
    })
  }
}

/** A pad a later request routes whose via sites `traces` all block, although
 * the supplied copper left `openSites` free; the least blocked site first. */
export type SealedPendingPad = { port: string; openSites: Site[] }

/** Pads named by `input.pendingRoutingAccess` that `traces` seal: they lose
 * every via site and have no surface exit left. Pads on the via target layer
 * escape without a via and are never sealed. */
export function getSealedPendingPads(
  input: SimpleRouteJson,
  traces: Trace[],
): SealedPendingPad[] {
  const targetLayer = getCopperLayerNames(input.layerCount).at(-1)!
  const clearance =
    input.minTraceToPadEdgeClearance ?? input.defaultObstacleMargin ?? 0.075
  const requestPorts = new Set(
    input.connections.flatMap((connection) =>
      connection.pointsToConnect.map((point) => point.pcb_port_id),
    ),
  )
  const laterTerminals = new Map<
    string,
    { connection: Connection; end: number }
  >()
  for (const access of input.pendingRoutingAccess ?? [])
    for (const connection of access.connections)
      connection.pointsToConnect.forEach((point, end) => {
        if (point.pcb_port_id && !requestPorts.has(point.pcb_port_id))
          laterTerminals.set(point.pcb_port_id, { connection, end })
      })
  const laterPads = input.obstacles.flatMap((pad) => {
    const port = (pad as PortPad).circuitJsonMetadata?.pcb_port_id
    return port && laterTerminals.has(port) && !pad.layers.includes(targetLayer)
      ? [{ pad, port, owners: pad.connectedTo }]
      : []
  })
  if (!laterPads.length) return []
  const rules = JSON.stringify(
    Object.entries(input).filter(([name]) => !requestCollections.has(name)),
  )
  const supplied = fixedCopper({ ...input, obstacles: [] })
  const routed = traces.flatMap(routeCopper)
  const reach =
    MAX_SITE_SURFACE_LENGTH + (input.minViaPadDiameter ?? 0.3) / 2 + clearance
  const blocks = (site: Site, copper: Copper[]): boolean =>
    site.some((part) =>
      copper.some(
        (c) =>
          c.layer === part.layer &&
          clearanceToCopper(part.a, part.b, c) - part.radius < clearance,
      ),
    )
  const sealed: SealedPendingPad[] = []
  for (const pending of laterPads) {
    const near = (c: Copper): boolean =>
      clearanceToCopper(pending.pad.center, pending.pad.center, c) < reach
    const nearbyRouted = routed.filter(near)
    if (!nearbyRouted.length) continue
    const nearbySupplied = supplied.filter(near)
    const openSites = pendingViaSites(input, rules, pending).filter(
      (site) => !blocks(site, nearbySupplied),
    )
    if (
      !openSites.length ||
      openSites.some((site) => !blocks(site, nearbyRouted))
    )
      continue
    // Its sites are gone; it is sealed only if no other escape is left.
    const { connection, end } = laterTerminals.get(pending.port)!
    const escape = getPadEscape({
      input: {
        ...input,
        connections: [connection],
        traces: [...(input.traces ?? []), ...traces],
      },
      connection,
      end,
      viaTargetLayer: targetLayer,
    })
    if (escape !== null) continue
    // Keep the site this route came closest to leaving free first.
    const spareness = (site: Site): number =>
      Math.min(
        ...site.flatMap((part) =>
          nearbyRouted
            .filter((c) => c.layer === part.layer)
            .map((c) => clearanceToCopper(part.a, part.b, c) - part.radius),
        ),
      )
    sealed.push({
      port: pending.port,
      openSites: openSites.toSorted((a, b) => spareness(b) - spareness(a)),
    })
  }
  return sealed
}

/** Keepouts covering one via site, as round obstacles along its copper. */
export function getViaSiteKeepouts(site: Site): Obstacle[] {
  return site.flatMap((part) => {
    const length = Math.hypot(part.b.x - part.a.x, part.b.y - part.a.y)
    const count = Math.ceil(length / part.radius)
    return Array.from({ length: count + 1 }, (_, index) => ({
      type: "rect",
      shape: "circle" as const,
      center: {
        x: part.a.x + (count ? ((part.b.x - part.a.x) * index) / count : 0),
        y: part.a.y + (count ? ((part.b.y - part.a.y) * index) / count : 0),
      },
      width: 2 * part.radius,
      height: 2 * part.radius,
      layers: [part.layer],
      connectedTo: [],
    }))
  })
}
