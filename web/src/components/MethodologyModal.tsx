import { useEffect } from 'react'
import { X } from 'lucide-react'
import type { StatsMetadata } from '../types/treemetry'

interface MethodologyModalProps {
  isOpen: boolean
  metadata: StatsMetadata | null
  onClose: () => void
}

export function MethodologyModal({
  isOpen,
  metadata,
  onClose,
}: MethodologyModalProps) {
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !metadata) return null

  return (
    <div
      id="methodology-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <div
        id="methodology-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="methodology-modal-title"
        className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[86dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2
            id="methodology-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            Metodologi &amp; Sumber Data
          </h2>

          <button
            id="close-methodology-modal-btn"
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm text-slate-700">
          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div>
              <dt className="text-xs text-slate-500">Wilayah</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {metadata.province}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Tahun Data</dt>
              <dd className="mt-0.5 font-medium text-slate-900 tabular-nums">
                {metadata.epoch_year}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Tutupan Lahan</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {metadata.land_cover_source}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Biomassa (AGB)</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {metadata.biomass_source}
              </dd>
            </div>
          </dl>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Rumus Konversi (IPCC, 2006)
            </h3>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs text-slate-800 tabular-nums">
              <p>AGBC (tC/ha) = AGB (t/ha) × {metadata.carbon_fraction}</p>
              <p>CO₂e (tCO₂e/ha) = AGBC (tC/ha) × (44 / 12)</p>
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Harmonisasi Spasial
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tabulasi silang antara MapBiomas Indonesia dan ESA CCI Biomass
              diselaraskan pada grid ~100 m dengan perhitungan luas per piksel.
            </p>
          </section>

          <section
            id="modal-mrv-caveat"
            className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1"
          >
            <h3 className="text-xs font-semibold text-slate-900">
              Batasan Estimasi Karbon
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {metadata.mrv_caveat}
            </p>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-emerald-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
