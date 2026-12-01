// Display ranges for the code panel of one chapter.
//
// Each frame only shows part of agent.js. If every frame picked its own
// window around its own focus, the panel would swap dozens of unrelated
// lines whenever the focus moved, even when the frame changed three lines.
// Instead, a chapter shares one set of visible lines: a line that sits near
// the focus in any frame stays visible in every frame where it exists. Moving
// between frames then only adds or removes the lines the frame really changed,
// and the panel scrolls to the new focus.

const FOCUS_START = "// !focus(start)"
const FOCUS_END = "// !focus(end)"

export function getChapterDisplayRanges(annotatedCodes, {
  contextLines = 4,
  mergeGap = 3,
} = {}) {
  const frames = annotatedCodes.map(parseAnnotatedCode)

  let nextId = 0
  const createId = () => nextId++
  frames.forEach((frame, index) => {
    frame.ids = index === 0
      ? frame.lines.map(createId)
      : carryLineIds(frames[index - 1], frame, createId)
  })

  const visibleIds = new Set()
  for (const frame of frames) {
    frame.focus.forEach((isFocus, index) => {
      if (!isFocus) return
      const from = Math.max(0, index - contextLines)
      const to = Math.min(frame.lines.length - 1, index + contextLines)
      for (let line = from; line <= to; line += 1) visibleIds.add(frame.ids[line])
    })
  }

  return frames.map((frame) => {
    const visible = new Array(frame.annotatedLength).fill(false)
    frame.ids.forEach((id, index) => {
      if (visibleIds.has(id)) visible[frame.annotatedIndex[index]] = true
    })
    for (const index of frame.markerIndexes) visible[index] = true
    return formatRanges(visible, mergeGap)
  })
}

function parseAnnotatedCode(annotatedCode) {
  const lines = []
  const focus = []
  const annotatedIndex = []
  const markerIndexes = []
  let insideFocus = false
  const annotatedLines = annotatedCode.split("\n")

  annotatedLines.forEach((line, index) => {
    if (line === FOCUS_START || line === FOCUS_END) {
      insideFocus = line === FOCUS_START
      markerIndexes.push(index)
      return
    }
    lines.push(line)
    focus.push(insideFocus)
    annotatedIndex.push(index)
  })

  if (!focus.some(Boolean)) {
    throw new Error("Agent step needs a complete focus range")
  }

  return {
    annotatedIndex,
    annotatedLength: annotatedLines.length,
    focus,
    lines,
    markerIndexes,
  }
}

// Unchanged lines keep the id they had in the previous frame.
function carryLineIds(previous, current, createId) {
  const a = previous.lines
  const b = current.lines
  const ids = new Array(b.length)

  let prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    ids[prefix] = previous.ids[prefix]
    prefix += 1
  }

  let suffix = 0
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    ids[b.length - 1 - suffix] = previous.ids[a.length - 1 - suffix]
    suffix += 1
  }

  const middleA = a.slice(prefix, a.length - suffix)
  const middleB = b.slice(prefix, b.length - suffix)
  for (const [indexA, indexB] of matchCommonLines(middleA, middleB)) {
    ids[prefix + indexB] = previous.ids[prefix + indexA]
  }

  for (let index = 0; index < ids.length; index += 1) {
    if (ids[index] === undefined) ids[index] = createId()
  }
  return ids
}

// Longest common subsequence of two line lists, as [indexA, indexB] pairs.
function matchCommonLines(a, b) {
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j]
        ? table[i + 1][j + 1] + 1
        : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }

  const pairs = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      pairs.push([i, j])
      i += 1
      j += 1
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i += 1
    } else {
      j += 1
    }
  }
  return pairs
}

// 1-based inclusive runs, e.g. "1:12,40:58". Short gaps are filled in,
// because a "// ..." marker that hides one or two lines only adds noise.
function formatRanges(visible, mergeGap) {
  const runs = []
  visible.forEach((isVisible, index) => {
    if (!isVisible) return
    const last = runs.at(-1)
    if (last && index - last.end - 1 <= mergeGap) last.end = index
    else runs.push({ start: index, end: index })
  })
  return runs.map(({ start, end }) => `${start + 1}:${end + 1}`).join(",")
}
