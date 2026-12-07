# A13 native bus request

This is the actual 94-connection request from the ordinary A13 TSX circuit in
ShiboSoftwareDev/core-ddr-benchmark#36 (`77beabdca6b8d611b64c6bb4b9dd64dd7bcbf7f4`),
rendered through Core `b0b20814972832ddbc527a672222226bdcce985c`.
The captured native request includes Bus Lanes' resolved `allowedLayers`.
All other fields are identical to Core's `BUSES` phase input: original board-world
millimetres, +X right, +Y up, unchanged pads, widths, rules, buses and length-only pairs.
No escape sites, completed traces or hand-selected routing hints are supplied.

On Bus Lanes `05592d4f15276b7056f75a12df5f9d427b896bce`, the existing surface
negotiator freezes the three length-only pairs even though they have no completed
rails. It immediately returns no candidate. The ordinary Core render exhausts its
unchanged 120-second budget in the bus phase and exports 0/96 connected signals.

The numeric repro records that rejected real request. It deliberately emits no
failed routing SVG. The stacked fix must route and independently validate the
complete request before publishing a completed snapshot.

Benchmark effect: fixture and repro only; solver behaviour is unchanged.
