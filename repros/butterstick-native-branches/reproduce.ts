import { expect } from "bun:test"
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { BusLanesPipelineSolver } from "../../lib"
import { expectCompletedRouting } from "../../tests/fixtures/expect-completed-routing"

const args: ConstructorParameters<typeof BusLanesPipelineSolver> = JSON.parse(
  gunzipSync(
    readFileSync(new URL("./request.json.gz", import.meta.url)),
  ).toString(),
)
const captured = structuredClone(args[0])
const solver = new BusLanesPipelineSolver(...args)
const prepared = structuredClone(solver.input)
solver.solve()
expect(args[0]).toEqual(captured)
expectCompletedRouting(solver, prepared)
console.log({
  solved: solver.solved,
  requested: captured.connections.length,
  traces: solver.traces.length,
  iterations: solver.iterations,
})
