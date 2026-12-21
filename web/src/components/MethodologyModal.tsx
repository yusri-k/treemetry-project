import { useEffect } from 'react'
import { BookOpen, FlaskConical, Grid2x2, ShieldAlert, X } from 'lucide-react'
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onClick={onClose}
    >
      <div
        id="methodology-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="methodology-modal-title"
        className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-900 text-emerald-50 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="methodology-modal-title"
                className="text-sm font-semibold text-slate-900"
              >
                Metodologi MRV &amp; Metadata Dataset
              </h2>
              <p className="text-[11px] text-slate-500">
                Treemetry v1.0 MVP · {metadata.province}
              </p>
            </div>
          </div>

          <button
            id="close-methodology-modal-btn"
            type="button"
            aria-label="Tutup modal metodologi"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-slate-700">
          {/* Active Dataset Metadata */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Metadata Dataset Aktif
              </h3>
              {metadata.is_mock && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                  <FlaskConical className="w-3 h-3 text-amber-700" />
                  <span>Mock Data Preview</span>
                </span>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">
                  Provinsi
                </dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {metadata.province}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">
                  Tahun Epoch (Overlap)
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {metadata.epoch_year}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">
                  Sumber Tutupan Lahan
                </dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {metadata.land_cover_source}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">
                  Sumber Biomassa (AGB)
                </dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {metadata.biomass_source}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">
                  Fraksi Karbon (CF)
                </dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-800 tabular-nums">
                  {metadata.carbon_fraction}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">
                  Faktor Konversi CO₂e
                </dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-800 tabular-nums">
                  {metadata.co2e_factor} (44 / 12)
                </dd>
              </div>
            </dl>
          </section>

          {/* IPCC (2006) Conversion Formulas */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Rumus Konversi Karbon (IPCC, 2006)
            </h3>
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 font-mono text-[11px] text-slate-800">
              <div className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1.5 border border-slate-100">
                <span>AGBC (tC/ha) = AGB (t/ha) × {metadata.carbon_fraction}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1.5 border border-slate-100">
                <span>CO₂e (tCO₂e/ha) = AGBC (tC/ha) × (44 / 12)</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Total stok karbon wilayah dihitung dari penjumlahan tabulasi silang tiap kelas tutupan lahan, dengan densitas rata-rata tertimbang luas (<code>total_agbc_tc / total_area_ha</code>).
            </p>
          </section>

          {/* Spatial Harmonization Note */}
          <section className="rounded-lg border border-slate-200 bg-white p-3.5 flex items-start gap-2.5">
            <Grid2x2 className="w-4 h-4 text-emerald-800 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-slate-900">
                Harmonisasi Spasial (~100 m Grid)
              </h3>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Pada pipeline produksi Google Earth Engine &amp; Colab, tabulasi silang antara MapBiomas Indonesia dan ESA CCI Biomass dilakukan pada grid terselaraskan beresolusi ~100 m (mengikuti resolusi asli ESA CCI Biomass) dengan perhitungan luas berbasis <code>pixelArea()</code>.
              </p>
            </div>
          </section>

          {/* Mandatory MRV Scope Caveat */}
          <section
            id="modal-mrv-caveat"
            className="rounded-lg border border-amber-300/80 bg-amber-50/75 p-3.5 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-amber-800 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-amber-950">
                Batasan Metodologi MRV (Wajib Diperhatikan)
              </h3>
              <p className="text-[11px] text-amber-950/90 leading-relaxed">
                {metadata.mrv_caveat}
              </p>
            </div>
          </section>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-emerald-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
