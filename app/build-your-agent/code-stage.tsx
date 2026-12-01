"use client"

import type { HighlightedCode } from "codehike/code"
import type { ReactNode } from "react"
import { useEffect, useMemo, useState } from "react"
import { Code2, Crosshair, FileCode2, X } from "lucide-react"
import { useSelectedIndex } from "codehike/utils/selection"
import { tokenTransitions } from "../components/annotations/token-transitions"
import { ThemedPre } from "../components/themed-pre"
import { CopyButton } from "./button"
import { focus } from "./focus"
import { LiveDemo } from "./livedemo"
import { useLlmSettings } from "./use-llm-settings"
import type { Locale } from "@/lib/i18n"
import type { StepMeta } from "@/lib/tutorial-chapters"
import { extractHighlightedCodeText } from "@/lib/tutorial-files"
import { injectLlmSettingsIntoHelper } from "@/lib/build-your-agent-llm"
import { loadStepRuntimeCode } from "@/lib/tutorial-runtime-client"

type CodeStageFile = {
  copyText?: string
  fileName: string
  lang: string
  meta: string
  runtimeCode?: string
}

type CodeStageStep = {
  file: CodeStageFile
  highlightedCode: HighlightedCode | null
}

const codeHandlers = [
  tokenTransitions,
  focus,
]

export function CodeStage({
  locale,
  sharedFiles,
  stepMeta,
  steps,
}: {
  locale: Locale
  sharedFiles: CodeStageFile[]
  stepMeta?: StepMeta[]
  steps: CodeStageStep[]
}) {
  const [selectedIndex] = useSelectedIndex()
  const { apiToken, llmProvider } = useLlmSettings()
  const resolvedSharedFiles = useMemo(
    () =>
      sharedFiles.map((file) => {
        if (file.fileName !== "helper.js") {
          return file
        }

        const settings = { apiToken, llmProvider }

        return {
          ...file,
          // 代码面板只显示占位符，真 token 只进运行时代码。
          // The panel shows a placeholder; the real token only goes into runtime code.
          copyText: injectLlmSettingsIntoHelper(file.copyText || "", {
            ...settings,
            apiToken: apiToken ? "YOUR_API_TOKEN" : "",
          }),
          runtimeCode: injectLlmSettingsIntoHelper(
            file.runtimeCode || "",
            settings,
          ),
        }
      }),
    [apiToken, llmProvider, sharedFiles],
  )
  const currentStep = steps[selectedIndex] || steps[0]
  const currentMeta = stepMeta?.[selectedIndex] || stepMeta?.[0]
  const files = useMemo(
    () =>
      currentStep
        ? [
          currentStep.file,
          ...resolvedSharedFiles.filter(
            (file) => file.fileName !== currentStep.file.fileName,
          ),
        ]
        : [],
    [currentStep, resolvedSharedFiles],
  )
  const [activeFileName, setActiveFileName] = useState<string | null>(null)
  const activeIndex = Math.max(
    0,
    files.findIndex((file) => file.fileName === activeFileName),
  )
  const activeFile = files[activeIndex] || null
  // 只有本章主文件有高亮 tokens；helper.js 走轻量的本地高亮。
  // Only the chapter file has highlighted tokens; helper.js uses the light local highlighter.
  const highlightedCode =
    activeIndex === 0 ? currentStep?.highlightedCode ?? null : null
  const canToggleFull = activeIndex === 0 && highlightedCode !== null

  const [fullMode, setFullMode] = useState(false)
  const [fullCodeState, setFullCodeState] = useState<{
    stepIndex: number
    code: string
  } | null>(null)
  const [fullCodeError, setFullCodeError] = useState<string | null>(null)

  useEffect(() => {
    setFullMode(false)
    setFullCodeError(null)
  }, [selectedIndex, activeFileName])

  useEffect(() => {
    if (!fullMode || !canToggleFull) {
      return
    }

    if (fullCodeState?.stepIndex === selectedIndex) {
      return
    }

    let cancelled = false
    setFullCodeError(null)

    void loadStepRuntimeCode(selectedIndex)
      .then((code) => {
        if (!cancelled) {
          setFullCodeState({ stepIndex: selectedIndex, code })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFullCodeError(
            locale === "cn"
              ? "完整源码加载失败，已保留聚焦片段。"
              : "Failed to load full source.",
          )
          setFullMode(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [canToggleFull, fullCodeState?.stepIndex, fullMode, locale, selectedIndex])

  const isFullView = fullMode && canToggleFull
  const loadedFullCode =
    isFullView && fullCodeState?.stepIndex === selectedIndex
      ? fullCodeState.code
      : null

  const focusedCopyText =
    activeFile?.copyText ?? extractHighlightedCodeText(highlightedCode)
  const activeCopyText = loadedFullCode ?? focusedCopyText

  const activeRender = isFullView
    ? loadedFullCode !== null
      ? <DynamicCodeBlock code={loadedFullCode} />
      : (
        <div className="flex h-full min-h-[12rem] items-center justify-center font-mono text-xs text-[var(--muted)]">
          {locale === "cn" ? "正在加载完整源码..." : "Loading full source..."}
        </div>
      )
    : highlightedCode
      ? (
        // 章内逐帧做 token 过渡；换章时整块重挂载并淡入，避免几百个 token 同时乱飞。
        // Frames within a chapter animate token by token; a new chapter remounts and fades in.
        <ThemedPre
          key={currentMeta?.chapterId}
          code={highlightedCode}
          handlers={codeHandlers}
          className="h-full bg-transparent"
        />
      )
      : activeFile
        ? <DynamicCodeBlock code={focusedCopyText} />
        : null

  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!mobileOpen) {
      return
    }

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false)
      }
    }

    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [mobileOpen])

  if (!currentStep || !activeFile) {
    return null
  }

  const mobileLabel = locale === "cn" ? "查看代码" : "View code"
  const closeLabel = locale === "cn" ? "关闭代码" : "Close code"
  const stepBadge = currentMeta
    ? `${currentMeta.chapterCode} · ${String(currentMeta.frameInChapter).padStart(2, "0")}/${String(currentMeta.chapterStepCount).padStart(2, "0")}`
    : null

  return (
    <div className="scrolly-stage-ui">
      <button
        type="button"
        className="scrolly-mobile-trigger"
        aria-label={mobileLabel}
        onClick={() => setMobileOpen(true)}
      >
        <Code2 aria-hidden="true" size={18} />
        <span>{locale === "cn" ? "代码" : "Code"}</span>
      </button>
      <div
        className={`scrolly-mobile-backdrop${
          mobileOpen ? " scrolly-mobile-backdrop--open" : ""
        }`}
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
      />
      <div
        className={`scrolly-mobile-panel${
          mobileOpen ? " scrolly-mobile-panel--open" : ""
        }`}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? "true" : undefined}
        aria-label={mobileOpen ? mobileLabel : undefined}
      >
        <div className="scrolly-mobile-header">
          <button
            type="button"
            className="scrolly-mobile-close"
            aria-label={closeLabel}
            onClick={() => setMobileOpen(false)}
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <div className="scrolly-stage__body">
          {files.length > 1 ? (
            <div className="scrolly-tabs" role="tablist">
              {files.map((file) => {
                const isActive =
                  file.fileName === activeFile.fileName

                return (
                  <button
                    key={file.fileName}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`scrolly-tab${
                      isActive ? " scrolly-tab--active" : ""
                    }`}
                    onClick={() => {
                      setActiveFileName(file.fileName)
                    }}
                  >
                    {file.fileName}
                  </button>
                )
              })}
            </div>
          ) : null}

          <div className="scrolly-code">
            <div className="scrolly-code__toolbar">
              <div className="scrolly-code__meta-group">
                <span className="scrolly-code__dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                {stepBadge ? (
                  <span className="scrolly-code__pill">{stepBadge}</span>
                ) : null}
                <span className="scrolly-code__meta">
                  {activeFile.fileName}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {canToggleFull ? (
                  <button
                    type="button"
                    onClick={() => setFullMode((current) => !current)}
                    aria-pressed={isFullView}
                    className={`scrolly-code__mode-btn${
                      isFullView ? " scrolly-code__mode-btn--active" : ""
                    }`}
                  >
                    {isFullView ? (
                      <>
                        <Crosshair size={12} />
                        <span>{locale === "cn" ? "聚焦片段" : "Focus"}</span>
                      </>
                    ) : (
                      <>
                        <FileCode2 size={12} />
                        <span>{locale === "cn" ? "完整源码" : "Full"}</span>
                      </>
                    )}
                  </button>
                ) : null}
                <LiveDemo
                  activeFileName={activeFile.fileName}
                  entryFileName={currentStep.file.fileName}
                  files={files.map((file) => ({
                    code: file.runtimeCode ?? "",
                    fileName: file.fileName,
                    lang: file.lang,
                    meta: file.meta,
                    needsRuntimeFetch: file.runtimeCode === undefined,
                  }))}
                  locale={locale}
                  stepIndex={selectedIndex}
                />
                <CopyButton text={activeCopyText} />
              </div>
            </div>
            {fullCodeError ? (
              <div className="border-b border-[var(--code-line)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[11px] text-[var(--muted)]">
                {fullCodeError}
              </div>
            ) : null}
            <div
              key={`${activeFile.fileName}-${isFullView ? "full" : "focus"}`}
              role="tabpanel"
              aria-label={activeFile.fileName}
              className="scrolly-stage__scroll"
            >
              {activeRender}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function DynamicCodeBlock({
  code,
}: {
  code: string
}) {
  return (
    <pre className="scrolly-code__dynamic-pre bg-transparent text-[12px] leading-[19px] text-[var(--text)]">
      <code>{highlightJavaScript(code)}</code>
    </pre>
  )
}

const javascriptTokenPattern = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:async|await|const|else|export|for|from|function|if|import|let|new|null|return|throw|true|false|try|catch|while)\b|\b\d+(?:\.\d+)?\b)/g

function highlightJavaScript(code: string) {
  const parts: ReactNode[] = []
  let cursor = 0

  for (const match of code.matchAll(javascriptTokenPattern)) {
    const index = match.index

    if (index > cursor) {
      parts.push(code.slice(cursor, index))
    }

    parts.push(
      <span
        key={`${index}-${match[0]}`}
        className={`syntax-token syntax-token--${getTokenKind(match[0])}`}
      >
        {match[0]}
      </span>,
    )
    cursor = index + match[0].length
  }

  parts.push(code.slice(cursor))
  return parts
}

function getTokenKind(token: string) {
  if (token.startsWith("//") || token.startsWith("/*")) {
    return "comment"
  }

  if (/^["'`]/.test(token)) {
    return "string"
  }

  if (/^\d/.test(token)) {
    return "number"
  }

  return "keyword"
}
