import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, X } from 'lucide-react';
import { ALL_WORLD_BANK_INDICATORS } from '../data/africaConstants';
import { getIndicatorSourceMeta } from '../utils/officialSources';
import {
  CARD_HOVER,
  TACTILE_TAP,
  modalBackdropVariants,
  modalZoomVariants,
  staggerContainerVariants,
  staggerItemVariants,
} from '../utils/motionPresets';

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
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="sources-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Data sources and methodology"
          data-testid="sources-modal"
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 dark:bg-[#060911]/80 p-3 backdrop-blur-sm sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            variants={modalZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl glass-panel modal-luminous-shell"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/30 glow-cyan">
                  <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                </span>
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Official Data Sources &amp; Provenance
                </h2>
              </div>
              <motion.button
                type="button"
                whileTap={TACTILE_TAP}
                onClick={onClose}
                aria-label="Close data sources modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 atlas-scroll">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  Multi-Agency Official Open Data Pipeline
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

              <motion.div
                variants={staggerContainerVariants}
                initial="initial"
                animate="animate"
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                <motion.div
                  variants={staggerItemVariants}
                  whileHover={CARD_HOVER}
                  className="rounded-xl glass-panel-subtle border border-emerald-500/20 hover:border-emerald-400/45 p-3.5 transition-shadow hover:shadow-[0_0_20px_rgba(16,185,129,0.16)]"
                >
                  <div className="font-display text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    WHO Global Health Observatory (GHO API)
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">
                    Live direct OData pulls for life expectancy, Universal Health Coverage (UHC) index,
                    physician density, maternal &amp; infant mortality (UN MMEIG / IGME), DTP3
                    immunization (WHO / UNICEF), and ambient PM2.5 air quality.
                  </p>
                </motion.div>

                <motion.div
                  variants={staggerItemVariants}
                  whileHover={CARD_HOVER}
                  className="rounded-xl glass-panel-subtle border border-sky-500/20 hover:border-sky-400/45 p-3.5 transition-shadow hover:shadow-[0_0_20px_rgba(14,165,233,0.16)]"
                >
                  <div className="font-display text-xs font-semibold text-sky-800 dark:text-sky-200">
                    United Nations (UNSD SDG, WPP, OCHA &amp; Agencies)
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">
                    Direct UN Statistics Division SDG Global Database pulls for poverty, electricity
                    access (SDG 7), safely managed drinking water (SDG 6 / JMP), and women in parliament
                    (SDG 5 / IPU), plus UN Population Division, UNESCO UIS, ILOSTAT, FAO, ITU, and UN
                    OCHA ReliefWeb live dispatches.
                  </p>
                </motion.div>

                <motion.div
                  variants={staggerItemVariants}
                  whileHover={CARD_HOVER}
                  className="rounded-xl glass-panel-subtle border border-cyan-500/20 hover:border-cyan-400/45 p-3.5 transition-shadow hover:shadow-[0_0_20px_rgba(6,182,212,0.16)]"
                >
                  <div className="font-display text-xs font-semibold text-cyan-800 dark:text-cyan-200">
                    IMF World Economic Outlook &amp; World Bank / OECD
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">
                    Direct IMF DataMapper fiscal &amp; macroeconomic series (real GDP growth, CPI
                    inflation, general government gross debt, current account balance, unemployment)
                    paired with {ALL_WORLD_BANK_INDICATORS.length} World Bank / OECD 10-year WDI series.
                  </p>
                </motion.div>

                <motion.div
                  variants={staggerItemVariants}
                  whileHover={CARD_HOVER}
                  className="rounded-xl glass-panel-subtle border border-amber-500/20 hover:border-amber-400/45 p-3.5 transition-shadow hover:shadow-[0_0_20px_rgba(245,158,11,0.16)]"
                >
                  <div className="font-display text-xs font-semibold text-amber-800 dark:text-amber-200">
                    NASA EONET, UN GDACS, USGS, Open-Meteo &amp; News
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">
                    Real-time 24–48h natural hazards and ocean turmoil from NASA EONET, UN GDACS, and
                    USGS, live Open-Meteo WMO weather, NASA Blue Marble imagery, and filtered live
                    country news streams powering the bottom Country Live Feed.
                  </p>
                </motion.div>
              </motion.div>

              <div>
                <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white mb-2">
                  Tracked Multi-Agency Indicator Provenance ({ALL_WORLD_BANK_INDICATORS.length} WDI + 16 Direct WHO / IMF / UN SDG)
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
                          <td className="px-3 py-1.5 font-mono text-cyan-800 dark:text-cyan-200">
                            {ind.code}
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
                <strong className="text-slate-900 dark:text-slate-200">Live Pull &amp; Attribution:</strong>{' '}
                Selecting any nation fetches live official releases from WHO, UNSD, IMF, World Bank,
                UN OCHA ReliefWeb, Wikipedia, and Open-Meteo. Every metric displays its originating
                agency and exact collection year so you always know where a number came from and when it
                was collected.
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
