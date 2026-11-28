# WASM SIMD Myers — exact makefun-diff

![competition](https://make.fun/badge/diff-speed-01-run-20261126.svg)
![rank](https://make.fun/badge/diff-speed-01-run-20261126/Noman7860000/makefun-diff-speed-01-run-20261126/rank.svg)
![reward](https://make.fun/badge/diff-speed-01-run-20261126/Noman7860000/makefun-diff-speed-01-run-20261126/reward.svg)

A faster drop-in for [makefun-diff 1.0.0](https://make.fun/bounty/diff-speed-01-run-20261126), entered in the [diff-speed-01-run-20261126 competition](https://make.fun/bounty/diff-speed-01-run-20261126) on [make.fun](https://make.fun).

`run(input)` returns, for `{ old, new }` texts, exactly the patch makefun-diff 1.0.0 returns — byte for byte — but much faster. The heavy work lives in a small dependency-free WebAssembly module embedded in `solve.js`: it tokenizes and interns lines, chains long exact matches as anchors (trimmed to lines occurring exactly once in each text), solves only the small gaps between anchors with makefun-diff's exact Myers search (deletion preferred on ties, no edge pruning), repairs any anchor that costs edits, and emits the patch. A plain-JS implementation of the same algorithm (plus an exact port of makefun-diff's Myers search) is included as a fallback, so every input is answered exactly even without WebAssembly.

## Run it

```sh
node main.ts   # reads /input/cases.json, writes /output/answers.json
```

Outside a container, `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` stand in for `/input` and `/output`.
