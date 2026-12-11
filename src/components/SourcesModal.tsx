import { useEffect } from 'react';
import { BookOpen, ExternalLink, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ALL_WORLD_BANK_INDICATORS } from '../data/africaConstants';
import { getIndicatorSourceMeta } from '../utils/officialSources';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';
import { BuiltByCredit } from './BuiltByCredit';
import { PanelErrorBoundary } from './PanelErrorBoundary';

interface SourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SourcesModal({ isOpen, onClose }: SourcesModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <PanelErrorBoundary title="Sources" resetKey={String(isOpen)}>
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="sources-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="true"
          aria-label="Data sources and methodology"
          data-testid="sources-modal"
          className="atlas-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell"
          >
        <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Official Data Sources
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close data sources modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 atlas-scroll">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Trusted Public Data Sources
            </h3>
            <p className="mt-1.5 text-slate-700 dark:text-slate-300">
              LEFATSHE.WORLD queries public statistical releases directly from official international
              organizations — including the{' '}
              <strong className="text-slate-900 dark:text-white">World Health Organization (WHO)</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">United Nations Statistics Division (UNSD / UN SDG)</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">International Monetary Fund (IMF)</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">World Bank &amp; OECD</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">ILO (ILOSTAT)</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">UNESCO (UIS)</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">UN FAO</strong>,{' '}
              <strong className="text-slate-900 dark:text-white">UN ITU</strong>, and{' '}
              <strong className="text-slate-900 dark:text-white">UN OCHA ReliefWeb</strong>. Every
              displayed metric credits its originating organization and collection year. No figures
              are fabricated; whenever an organization has not published data for a country, the
              section explicitly states{' '}
              <span className="font-mono text-slate-900 dark:text-slate-200">Data not available</span>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl glass-panel-subtle p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  WHO Global Health Observatory (GHO API)
                </div>
                <a
                  href="https://www.who.int/data/gho"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open WHO Global Health Observatory"
                  className="shrink-0 text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                Live direct OData pulls for life expectancy, Universal Health Coverage (UHC) index,
                physician density, maternal &amp; infant mortality (UN MMEIG / IGME), DTP3
                immunization (WHO / UNICEF), and ambient PM2.5 air quality.
              </p>
            </div>

            <div className="rounded-xl glass-panel-subtle p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xs font-semibold text-sky-800 dark:text-sky-200">
                  United Nations (UNSD SDG, WPP, OCHA &amp; Agencies)
                </div>
                <a
                  href="https://unstats.un.org/sdgs/dataportal"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open UN SDG Data Portal"
                  className="shrink-0 text-sky-700 dark:text-sky-300 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                Direct UN Statistics Division SDG Global Database pulls for poverty, electricity
                access (SDG 7), safely managed drinking water (SDG 6 / JMP), and women in parliament
                (SDG 5 / IPU), plus UN Population Division, UNESCO UIS, ILOSTAT, FAO, ITU, and UN
                OCHA ReliefWeb live dispatches.
              </p>
            </div>

            <div className="rounded-xl glass-panel-subtle p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xs font-semibold text-cyan-800 dark:text-cyan-200">
                  IMF World Economic Outlook &amp; World Bank / OECD
                </div>
                <a
                  href="https://www.imf.org/external/datamapper"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open IMF DataMapper"
                  className="shrink-0 text-cyan-700 dark:text-cyan-300 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                Direct IMF DataMapper fiscal &amp; macroeconomic series (real GDP growth, CPI
                inflation, general government gross debt, current account balance, unemployment)
                paired with {ALL_WORLD_BANK_INDICATORS.length} World Bank / OECD 10-year WDI series.
              </p>
            </div>

            <div className="rounded-xl glass-panel-subtle p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xs font-semibold text-amber-800 dark:text-amber-200">
                  NASA EONET, UN GDACS, USGS, Open-Meteo &amp; News
                </div>
                <a
                  href="https://eonet.gsfc.nasa.gov/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open NASA EONET"
                  className="shrink-0 text-amber-700 dark:text-amber-300 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                Real-time 24–48h natural hazards and rough ocean conditions from NASA EONET, UN GDACS, and
                USGS, live Open-Meteo weather, NASA Blue Marble imagery, and filtered live
                country news streams powering the bottom Country Live Feed.
              </p>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white mb-2">
              Tracked World Indicators ({ALL_WORLD_BANK_INDICATORS.length} World Bank + 16 Direct WHO / IMF / UN)
            </h3>
            <div className="overflow-hidden rounded-xl border border-slate-900/10 dark:border-white/10">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-400">
                    <th className="px-3 py-2 font-medium">Code</th>
                    <th className="px-3 py-2 font-medium">Indicator</th>
                    <th className="px-3 py-2 font-medium">Originating Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.05]">
                  {ALL_WORLD_BANK_INDICATORS.map((ind) => (
                    <tr key={ind.code}>
                      <td className="px-3 py-1.5 font-mono">
                        <a
                          href={`https://data.worldbank.org/indicator/${encodeURIComponent(ind.code)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300 hover:underline"
                        >
                          <span>{ind.code}</span>
                          <ExternalLink className="h-2.5 w-2.5 opacity-70" aria-hidden="true" />
                        </a>
                      </td>
                      <td className="px-3 py-1.5 text-slate-800 dark:text-slate-200">
                        {ind.label}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">
                        {getIndicatorSourceMeta(ind.code).shortOrg}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl glass-panel-subtle p-3.5 text-[11px] text-slate-600 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-slate-200">Live updates:</strong>{' '}
            Country views pull from World Bank, Wikipedia, Open-Meteo, Google News RSS, and hazard
            feeds. IMF economic series load whenever available. Briefings list each source
            and the time they were updated. The AI readiness shaded map uses a bundled annual benchmark.
          </div>
          <BuiltByCredit className="px-1" />
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </PanelErrorBoundary>
  );
}
