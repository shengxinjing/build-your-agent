import test from "node:test"
import assert from "node:assert/strict"

import { getChapterDisplayRanges } from "./agent-display-ranges.mjs"

const lines = (count, prefix = "line") =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`)

const focusAt = (code, start, end) => [
  ...code.slice(0, start - 1),
  "// !focus(start)",
  ...code.slice(start - 1, end),
  "// !focus(end)",
  ...code.slice(end),
].join("\n")

test("a chapter keeps earlier focus areas visible when the focus moves", () => {
  const base = lines(60)
  const frameOne = focusAt(base, 5, 5)
  const frameTwo = focusAt(base, 50, 50)

  const [first, second] = getChapterDisplayRanges([frameOne, frameTwo], {
    contextLines: 2,
    mergeGap: 0,
  })

  // Both frames show the area around line 5 and the area around line 50,
  // so moving from one frame to the next swaps no unrelated lines.
  assert.equal(first, "3:9,50:54")
  assert.equal(second, "3:7,48:54")
})

test("lines added by a frame shift later ranges instead of replacing them", () => {
  const base = lines(30)
  const grown = [...base.slice(0, 10), "added", ...base.slice(10)]
  const frameOne = focusAt(base, 20, 20)
  const frameTwo = focusAt(grown, 11, 11)

  const [first, second] = getChapterDisplayRanges([frameOne, frameTwo], {
    contextLines: 1,
    mergeGap: 0,
  })

  assert.equal(first, "10:11,19:23")
  assert.equal(second, "10:14,22:24")
})

test("short gaps between visible runs are filled in", () => {
  const frame = focusAt(lines(20), 3, 3).split("\n")
  frame.splice(9, 0, "// !focus(start)")
  frame.splice(11, 0, "// !focus(end)")

  const [ranges] = getChapterDisplayRanges([frame.join("\n")], {
    contextLines: 0,
    mergeGap: 6,
  })

  assert.equal(ranges, "3:12")
})
