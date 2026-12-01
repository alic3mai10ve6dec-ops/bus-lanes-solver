import "bun-match-svg"
import { expect, test } from "bun:test"
import { BusLanesSolver } from "../lib"
import {
  getDdrLengthOnlyPairsSvg,
  loadDdrLengthOnlyPairs,
} from "./fixtures/ddr-length-only-pairs"

test("reproduces blocked DDR tuning beside length-only pairs", async (): Promise<void> => {
  const fixture = loadDdrLengthOnlyPairs()
  const { input, traces } = fixture
  const original = structuredClone(fixture)
  const validation = BusLanesSolver.forValidation(input, traces, {
    smoothTuning: true,
  })
  validation.solve()
  expect(validation.error).toBe("Error: Final bus length skew violation")
  const solver = BusLanesSolver.forRefinement(input, traces, {
    smoothTuning: true,
  })
  solver.solve()
  expect(solver.failed).toBe(true)
  expect(solver.error).toBe(
    "Error: Insufficient tuning clearance for source_trace_808",
  )
  expect(fixture).toEqual(original)
  await expect(
    getDdrLengthOnlyPairsSvg({
      fixture,
      traces,
      caption: "50 DDR paths connected; length tuning blocked",
    }),
  ).toMatchSvgSnapshot(import.meta.path, "pcb")
}, 240000)
