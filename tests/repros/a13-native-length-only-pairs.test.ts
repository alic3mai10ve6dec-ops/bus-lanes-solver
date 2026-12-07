import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { negotiateSurfaceRoutes } from "../../lib/negotiate-surface-routes"
import type { SimpleRouteJson } from "../../lib/types"

test("A13 length-only pairs have no joint native surface candidate", () => {
  const input: SimpleRouteJson = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "../fixtures/a13-native-buses/input.srj.json.gz",
          import.meta.url,
        ),
      ),
    ).toString(),
  )
  const routing = negotiateSurfaceRoutes(input, {
    native: input,
    pending: input,
    retained: [],
    traces: [],
    escapes: [],
  })
  expect(routing.next()).toEqual({ done: true, value: null })
})
