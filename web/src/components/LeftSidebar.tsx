import { Eye, EyeOff, Layers, Lock, Map as MapIcon, Sprout } from 'lucide-react'
import type { StatsMetadata } from '../types/treemetry'

interface LeftSidebarProps {
  adminLayerVisible: boolean
  onToggleAdminLayer: () => void
  regionCount: number
  metadata?: StatsMetadata
}

export function LeftSidebar({
  adminLayerVisible,
  onToggleAdminLayer,
  regionCount,
  metadata,
}: LeftSidebarProps) {
  return (
    <aside
      id="layer-sidebar"
      aria-label="Kontrol Layer Peta"
      className="w-[272px] shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-800" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Layer Control
          </h2>
        </div>
        <span className="font-mono text-[10px] text-slate-400">v1.0 Shell</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {/* Active Vector Layer */}
        <section aria-labelledby="vector-layers-heading" className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3
              id="vector-layers-heading"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              Vector Layers
            </h3>
            <span className="text-[10px] font-mono text-slate-400 tabular-nums">
              {adminLayerVisible ? '1 active' : '0 active'}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="mt-0.5 w-3.5 h-3.5 rounded-[3px] border-2 border-emerald-800 bg-emerald-700/15 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    Batas Administrasi
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    Kabupaten / Kota ({regionCount} poligon)
                  </p>
                </div>
              </div>

              <button
                id="toggle-admin-boundary-btn"
                type="button"
                role="switch"
                aria-checked={adminLayerVisible}
                aria-label="Toggle Administrative Boundary layer visibility"
                onClick={onToggleAdminLayer}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                  adminLayerVisible
                    ? 'border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70'
                    : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200/70'
                }`}
              >
                {adminLayerVisible ? (
                  <>
                    <Eye className="w-3.5 h-3.5 text-emerald-700" />
                    <span>On</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    <span>Off</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Placeholder Raster Layers for PR #2 */}
        <section aria-labelledby="raster-layers-heading" className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3
              id="raster-layers-heading"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              Raster Layers (COG)
            </h3>
            <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
              PR #2
            </span>
          </div>

          <div className="space-y-2">
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-100/70 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <MapIcon className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-700 leading-tight">
                      Tutupan Lahan
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                      {metadata?.land_cover_source ?? 'MapBiomas Indonesia'}
                    </p>
                  </div>
                </div>
                <Lock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              </div>
              <p className="mt-2 text-[10px] text-slate-500">
                Opacity slider &amp; interactive class legend scheduled for PR #2.
              </p>
            </div>

            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-100/70 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Sprout className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-700 leading-tight">
                      Densitas Karbon (AGBC)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                      {metadata?.biomass_source ?? 'ESA CCI Biomass'} (~100 m)
                    </p>
                  </div>
                </div>
                <Lock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              </div>
              <p className="mt-2 text-[10px] text-slate-500">
                Cloud-Optimized GeoTIFF overlay &amp; opacity control scheduled for PR #2.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Compact Technical Provenance Footer */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 text-[11px] text-slate-500 space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Basemap</span>
          <span className="font-medium text-slate-700">OpenFreeMap Positron</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">IPCC Factors</span>
          <span className="font-mono text-[10px] text-slate-700 tabular-nums">
            CF {metadata?.carbon_fraction ?? 0.47} · CO₂e {metadata?.co2e_factor ?? 3.6667}
          </span>
        </div>
      </div>
    </aside>
  )
}
