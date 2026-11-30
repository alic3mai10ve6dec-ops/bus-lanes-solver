import "./fixtures/pcb-snapshot"
import { expect, test } from "bun:test"
import { BusLanesSolver } from "../lib"
import {
  getDdrLengthOnlyPairsCircuit,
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
    getDdrLengthOnlyPairsCircuit({
      fixture,
      traces,
      caption: "50 DDR paths connected; length tuning blocked",
    }),
  ).toMatchPcbSnapshot({
    testPath: import.meta.path,
    svgOptions: {
      backgroundColor: "white",
      width: 1400,
      height: 1000,
      viewport: { minX: -5, maxX: 22, minY: -8, maxY: 10 },
      shouldDrawErrors: false,
      shouldDrawRatsNest: false,
      showErrorsInTextOverlay: false,
      showSolderMask: false,
      showSolderPaste: false,
    },
  })
}, 240000)
