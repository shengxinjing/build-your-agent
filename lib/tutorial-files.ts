export type TutorialSharedFileConfig = {
  path: string
  range?: string
  fileName?: string
}

export type TutorialDisplayFile = {
  fileName: string
  lang: string
  meta: string
  displayValue: string
  runtimeValue: string
}

export function parseCodeMeta(meta: string, lang: string) {
  const tokens = meta
    .split(/\s+/)
    .map((token) => token.trim())

  const fromMeta = tokens
    .find((token) => /\.[a-z0-9]+$/i.test(token))
  const range = tokens
    .find((token) => token.startsWith("range="))
    ?.replace(/^range=/, "")

  return {
    fileName: fromMeta
      ? sanitizeFileName(fromMeta)
      : getFallbackFileName(lang),
    lang: normalizeLangFromFileName(
      fromMeta || getFallbackFileName(lang),
      lang,
    ),
    range,
  }
}

export function parseLineRange(range?: string) {
  if (!range) {
    return null
  }

  const match = range.trim().match(/^(\d+)(?::(\d+))?$/)

  if (!match) {
    return null
  }

  const start = Number(match[1])
  const end = match[2] ? Number(match[2]) : start

  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    return null
  }

  if (start < 1 || end < start) {
    return null
  }

  return { start, end }
}

// A comma-separated list of ranges, e.g. "1:12,40:58".
export function parseLineRanges(range?: string) {
  if (!range) {
    return null
  }

  const ranges = range.split(",").map((part) => parseLineRange(part))

  if (ranges.some((item) => item === null)) {
    return null
  }

  return ranges as { start: number, end: number }[]
}

export function sliceCodeByRange(
  contents: string,
  range?: string,
) {
  const ranges = parseLineRanges(range)

  if (!ranges) {
    return contents
  }

  const lines = contents.split("\n")

  return ranges
    .map(({ start, end }) => lines.slice(start - 1, end).join("\n"))
    .join("\n// ...\n")
}

export function getExtension(fileName: string) {
  const match = fileName.match(/\.([a-z0-9]+)$/i)
  return match?.[1].toLowerCase() || ""
}

export function getEditorLanguage(fileName: string) {
  const extension = getExtension(fileName)

  if (extension === "js" || extension === "mjs") {
    return "javascript"
  }

  if (extension === "jsx") {
    return "javascript"
  }

  if (extension === "ts") {
    return "typescript"
  }

  if (extension === "tsx") {
    return "typescript"
  }

  if (extension === "json") {
    return "json"
  }

  if (extension === "sh") {
    return "shell"
  }

  if (extension === "md") {
    return "markdown"
  }

  return extension || "javascript"
}

function getFallbackFileName(lang: string) {
  const normalizedLang = lang.toLowerCase()

  if (normalizedLang === "mjs") {
    return "snippet.mjs"
  }

  if (normalizedLang === "ts") {
    return "snippet.ts"
  }

  if (normalizedLang === "html") {
    return "snippet.html"
  }

  if (normalizedLang === "css") {
    return "snippet.css"
  }

  return "snippet.js"
}

export function normalizeLangFromFileName(
  fileName: string,
  fallbackLang = "javascript",
) {
  const extension = getExtension(fileName)
  return extension || fallbackLang
}

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._/-]/g, "-")
}

type HighlightedToken = string | readonly [string, ...unknown[]]

export function extractHighlightedCodeText(
  highlightedCode:
    | {
      code?: string
      tokens?: readonly HighlightedToken[]
    }
    | null
    | undefined,
) {
  if (!highlightedCode) {
    return ""
  }

  if (highlightedCode.code) {
    return highlightedCode.code
  }

  if (!highlightedCode.tokens) {
    return ""
  }

  return highlightedCode.tokens
    .map((token) => (typeof token === "string" ? token : token[0]))
    .join("")
}
