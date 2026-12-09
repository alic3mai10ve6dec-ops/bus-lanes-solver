import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { BusLanesPipelineSolver } from "../../lib"
import { expectCompletedRouting } from "../../tests/fixtures/expect-completed-routing"

const args: ConstructorParameters<typeof BusLanesPipelineSolver> = JSON.parse(
  gunzipSync(
    readFileSync(new URL("./request.json.gz", import.meta.url)),
  ).toString(),
)
const original = structuredClone(args[0])
const solver = new BusLanesPipelineSolver(...args)
solver.solve()
expectCompletedRouting(solver, original)
console.log({
  solved: solver.solved,
  requested: original.connections.length,
  traces: solver.traces.length,
  iterations: solver.iterations,
})
