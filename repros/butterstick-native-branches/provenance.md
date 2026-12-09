# Native ButterStick branches

The exact Bus constructor arguments captured from the ordinary ButterStick TSX in [the public benchmark](https://github.com/ShiboSoftwareDev/core-ddr-benchmark/blob/243a8cd66f7fbcc847c25fbdcf522e51a342e819/user-circuits/butterstick.tsx). Core `756c92c20c630077732ae0bdf4269faf24c1f300` / Bus `1c2cc7438a0d06de2db812bf77e2d0c6b4820dc3`; Core 2514 changes only that Bus dependency pin. Original geometry, terminal order, groups, widths, layer domains and timing constraints are retained.

Request SHA-256: `514686742808b5f00b4caa80f9d30f4eb22e0e719f1a6074747b40b0203daf91`.

Run `timeout 120s bun repros/butterstick-native-branches/reproduce.ts`. Baseline fails while allocating/routing the branches. The fix coordinates native escapes and negotiates primary and tap carriers together in the existing solver. This local request has 54 connections; it is not the whole Core board, which requests 55 signals and delegates additional terminals to the autorouter.

The capture enables the existing automatic escape-site reservations. The constructor adds seven derived reservations to its cloned input. The repro checks caller-input immutability separately and validates accepted copper against that prepared input, including all reservations.
