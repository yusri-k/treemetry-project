import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Check, Link2 } from 'lucide-react'
import { copyTextToClipboard } from '../utils/urlState'

interface HeaderProps {
  regionName: string
  onOpenMethodology: () => void
}

export function Header({ regionName, onOpenMethodology }: HeaderProps) {
  const [isCopied, setIsCopied] = useState(false)
  const resetTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
      }
    }
  }, [])

  const handleCopyPermalink = useCallback(async () => {
    const ok = await copyTextToClipboard(window.location.href)
    if (!ok) return

    setIsCopied(true)
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
    }
    resetTimerRef.current = window.setTimeout(() => {
      setIsCopied(false)
      resetTimerRef.current = null
    }, 2000)
  }, [])

  return (
    <header
      id="treemetry-header"
      className="h-14 shrink-0 border-b border-slate-200 bg-white px-4 flex items-center justify-between gap-4 z-20"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-md bg-emerald-900 text-white flex items-center justify-center"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4"
            >
              <path d="M12 3L5 14h5l-2 5h8l-2-5h5L12 3z" />
            </svg>
          </div>
          <h1 className="text-base font-semibold tracking-tight text-slate-900">
            Treemetry
          </h1>
        </div>

        <span aria-hidden="true" className="h-4 w-px bg-slate-200 shrink-0" />

        <span
          id="active-region-pill"
          className="text-sm font-medium text-slate-600 truncate"
          title={regionName}
        >
          {regionName}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          id="copy-permalink-btn"
          type="button"
          onClick={() => void handleCopyPermalink()}
          aria-label={isCopied ? 'Tautan tersalin' : 'Salin tautan'}
          title="Salin tautan"
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
            isCopied
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {isCopied ? (
            <>
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="text-xs sm:text-sm">Tersalin</span>
            </>
          ) : (
            <>
              <Link2 className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="hidden sm:inline">Salin Tautan</span>
            </>
          )}
        </button>

        <button
          id="open-methodology-btn"
          type="button"
          onClick={onOpenMethodology}
          aria-label="Metodologi"
          title="Metodologi & Data"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-slate-500 shrink-0" />
          <span className="hidden sm:inline">Metodologi</span>
        </button>
      </div>
    </header>
  )
}
