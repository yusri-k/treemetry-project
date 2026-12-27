import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Check, FlaskConical, Link2, MapPin } from 'lucide-react'
import { copyTextToClipboard } from '../utils/urlState'

interface HeaderProps {
  regionName: string
  epochYear?: number
  isMock: boolean
  onOpenMethodology: () => void
}

export function Header({
  regionName,
  epochYear,
  isMock,
  onOpenMethodology,
}: HeaderProps) {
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
      className="h-12 shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4 z-20"
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded bg-emerald-900 text-emerald-50 flex items-center justify-center shadow-xs"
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
          <div className="flex items-baseline gap-2">
            <h1 className="text-[15px] font-semibold tracking-tight text-slate-900">
              Treemetry
            </h1>
            <span className="hidden sm:inline text-[11px] font-medium text-slate-400 tracking-wide uppercase">
              MRV WebGIS
            </span>
          </div>
        </div>

        <span aria-hidden="true" className="h-4 w-px bg-slate-200 shrink-0" />

        <div
          id="active-region-pill"
          className="inline-flex items-center gap-1 sm:gap-1.5 rounded-md border border-emerald-200/80 bg-emerald-50/70 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium text-emerald-900 min-w-0 max-w-[138px] sm:max-w-none"
          title={regionName}
        >
          <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-700 shrink-0" />
          <span className="truncate">{regionName}</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {epochYear !== undefined && (
          <span className="hidden md:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums">
            Epoch {epochYear}
          </span>
        )}

        <button
          id="copy-permalink-btn"
          type="button"
          onClick={() => void handleCopyPermalink()}
          aria-label={isCopied ? 'Tautan tersalin' : 'Salin tautan tampilan ini'}
          title="Salin tautan (permalink) tampilan saat ini"
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 sm:py-1 text-xs font-medium transition-colors cursor-pointer ${
            isCopied
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
          }`}
        >
          {isCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="text-[11px] sm:text-xs font-semibold">Tersalin</span>
            </>
          ) : (
            <>
              <Link2 className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <span className="hidden sm:inline">Salin Tautan</span>
            </>
          )}
        </button>

        <button
          id="open-methodology-btn"
          type="button"
          onClick={onOpenMethodology}
          aria-label="Buka informasi metodologi MRV"
          title="Metodologi MRV & Metadata Dataset"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 sm:px-2.5 py-1.5 sm:py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
          <span className="hidden sm:inline">Metodologi</span>
        </button>

        {isMock && (
          <span
            id="mock-data-badge"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900"
            title="Displaying synthetic schema-locked fixtures pending GEE/Colab COG & JSON outputs"
          >
            <FlaskConical className="w-3 h-3 text-amber-700 shrink-0" />
            <span>Mock Data Preview</span>
          </span>
        )}
      </div>
    </header>
  )
}
