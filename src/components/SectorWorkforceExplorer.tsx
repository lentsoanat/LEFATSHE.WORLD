import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Briefcase,
  Building2,
  Cpu,
  Download,
  ExternalLink,
  FileJson,
  GraduationCap,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CountryMetadata,
  IndustrySectorId,
  SectorWorkforceProfile,
  VisualTheme,
} from '../types/atlas';
import { buildSectorWorkforceCsv } from '../utils/intelligenceUtils';
import { formatCompactNumber } from '../utils/atlasMath';

interface SectorWorkforceExplorerProps {
  country: CountryMetadata;
  sectorId: IndustrySectorId;
  sectorLabel: string;
  visualTheme: VisualTheme;
  profile: SectorWorkforceProfile | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const AGE_BAR_COLORS = ['#38BDF8', '#22D3EE', '#10B981', '#F59E0B', '#F97316', '#94A3B8'];

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SectorWorkforceExplorer({
  country,
  sectorId,
  sectorLabel,
  visualTheme,
  profile,
  loading,
  error,
  onRefresh,
}: SectorWorkforceExplorerProps) {
  const isLight = visualTheme === 'light';
  const gridStroke = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';
  const tickColor = isLight ? '#475569' : '#94A3B8';

  const handleExportCsv = () => {
    if (!profile) return;
    const csv = buildSectorWorkforceCsv(profile);
    triggerDownload(
      `lefatshe_world_${country.cca3.toLowerCase()}_${sectorId}_workforce.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const handleExportJson = () => {
    if (!profile) return;
    triggerDownload(
      `lefatshe_world_${country.cca3.toLowerCase()}_${sectorId}_workforce.json`,
      JSON.stringify(profile, null, 2),
      'application/json;charset=utf-8;'
    );
  };

  return (
    <div className="space-y-4" data-testid="sector-workforce-explorer">
      {/* Header + Export Controls */}
      <div className="content-surface rounded-2xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {sectorLabel} — Workforce &amp; Public Data Drill-Down
              </h4>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {profile?.workforceScale?.takeaway ||
                `Employment shares for ${country.name} come from World Bank / ILO when that series is published.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {profile && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  data-testid="export-sector-csv"
                  className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-slate-900/12 dark:border-white/12 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]"
                >
                  <Download className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  data-testid="export-sector-json"
                  className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-slate-900/12 dark:border-white/12 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]"
                >
                  <FileJson className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>JSON</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-slate-900/12 dark:border-white/12 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{loading ? 'Loading…' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}

        {loading && !profile && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="h-16 animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/70" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/70" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/70" />
            </div>
            <div className="h-44 animate-pulse rounded-xl bg-slate-200/75 dark:bg-slate-800/65" />
          </div>
        )}

        {!loading && !profile && !error && (
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400" data-testid="sector-workforce-empty">
            No employment series has loaded for this sector yet.
          </p>
        )}

        {profile &&
          (!profile.workforceScale ||
            !profile.ageDistribution ||
            !profile.demographics ||
            !profile.publicSectorIntelligence) && (
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400" data-testid="sector-workforce-empty">
            This sector response was incomplete, so the breakdown stays hidden. Refresh to try the World Bank series again.
          </p>
        )}

        {profile?.workforceScale &&
          profile.ageDistribution &&
          profile.demographics &&
          profile.publicSectorIntelligence && (
          <div className="mt-4 space-y-4">
            {/* SUB-PANEL 1: WORKFORCE SCALE */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-2.5">
                <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  Total Workers
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums truncate">
                  {profile.workforceScale.totalWorkersDisplay}
                </div>
              </div>
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-2.5">
                <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  % of Labor Force
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-cyan-800 dark:text-cyan-300 tabular-nums">
                  {profile.workforceScale.pctOfLaborForce !== null
                    ? `${profile.workforceScale.pctOfLaborForce.toFixed(1)}%`
                    : 'N/A'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-2.5">
                <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  YoY Employment
                </div>
                <div
                  className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                    (profile.workforceScale.yoyEmploymentGrowthPct ?? 0) >= 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {profile.workforceScale.yoyEmploymentGrowthPct !== null
                    ? `${profile.workforceScale.yoyEmploymentGrowthPct >= 0 ? '+' : ''}${profile.workforceScale.yoyEmploymentGrowthPct.toFixed(1)}%`
                    : 'N/A'}
                </div>
              </div>
            </div>

            {/* SUB-PANEL 2: AGE DISTRIBUTION HISTOGRAM */}
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-slate-900/45 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Worker Age Distribution
                  </h5>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {profile.ageDistribution.takeaway}
                  </p>
                </div>
                {profile.ageDistribution.medianAge !== null && (
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-right">
                    <div className="text-[10px] text-slate-600 dark:text-slate-400">Median Age</div>
                    <div className="font-mono text-xs font-semibold text-cyan-800 dark:text-cyan-200 tabular-nums">
                      {profile.ageDistribution.medianAge.toFixed(1)} yrs
                    </div>
                  </div>
                )}
              </div>

              {profile.ageDistribution.brackets.length === 0 ? (
                <p className="mt-2.5 text-[11px] text-slate-600 dark:text-slate-400" data-testid="sector-age-empty">
                  {profile.ageDistribution.takeaway || 'No age brackets were published for this sector.'}
                </p>
              ) : (
              <div className="mt-2.5 h-44 w-full min-w-0" data-testid="sector-age-chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={profile.ageDistribution.brackets}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="bracket"
                      tick={{ fontSize: 11, fill: tickColor }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10.5, fill: tickColor }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
                        borderColor: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.14)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: isLight ? '#0F172A' : '#F8FAFC',
                      }}
                      formatter={(value: unknown, _name?: unknown, item?: { payload?: { estimatedWorkers?: number | null } }) => {
                        const pct = typeof value === 'number' ? value : Number(value);
                        const workers = item?.payload?.estimatedWorkers;
                        return [
                          workers !== null && workers !== undefined
                            ? `${pct.toFixed(1)}% (~${formatCompactNumber(workers)} workers)`
                            : `${pct.toFixed(1)}%`,
                          'Age Cohort Share',
                        ];
                      }}
                    />
                    <Bar dataKey="sharePct" radius={[6, 6, 0, 0]} maxBarSize={36}>
                      {profile.ageDistribution.brackets.map((entry, index) => (
                        <Cell
                          key={entry.bracket}
                          fill={AGE_BAR_COLORS[index % AGE_BAR_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              )}
            </div>

            {/* SUB-PANEL 3: WORKFORCE DEMOGRAPHICS (Gender, Urban/Rural, Education, Wages, Hubs) */}
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-slate-900/45 p-3 space-y-3">
              <div>
                <h5 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Workforce Demographics &amp; Compensation
                </h5>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {profile.demographics.takeaway}
                </p>
              </div>

              {/* Gender + Urban/Rural Split Bars */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Gender Split</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      F {profile.demographics.femalePct?.toFixed(0) ?? '—'}% / M{' '}
                      {profile.demographics.malePct?.toFixed(0) ?? '—'}%
                    </span>
                  </div>
                  <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="bg-violet-500"
                      style={{ width: `${profile.demographics.femalePct ?? 50}%` }}
                    />
                    <div
                      className="bg-sky-500"
                      style={{ width: `${profile.demographics.malePct ?? 50}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Geographic Split</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      Urban {profile.demographics.urbanPct?.toFixed(0) ?? '—'}% / Rural{' '}
                      {profile.demographics.ruralPct?.toFixed(0) ?? '—'}%
                    </span>
                  </div>
                  <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="bg-cyan-500"
                      style={{ width: `${profile.demographics.urbanPct ?? 60}%` }}
                    />
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${profile.demographics.ruralPct ?? 40}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Educational Attainment & Wage Brackets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {profile.demographics.education.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      <GraduationCap className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span>Educational Attainment</span>
                    </div>
                    <div className="mt-1.5 space-y-1.5">
                      {profile.demographics.education.map((ed) => (
                        <div key={ed.level} className="text-[11px]">
                          <div className="flex justify-between text-slate-700 dark:text-slate-300">
                            <span className="truncate">{ed.level}</span>
                            <span className="font-mono tabular-nums">{ed.sharePct.toFixed(0)}%</span>
                          </div>
                          <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-cyan-500/80"
                              style={{ width: `${Math.min(100, ed.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Annual Wage Tiers</span>
                    </span>
                    <span className="font-mono text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                      Med: {profile.demographics.medianAnnualWageUsd}
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1.5">
                    {profile.demographics.wageBrackets.map((wb) => (
                      <div
                        key={wb.tier}
                        className="flex items-center justify-between rounded-lg border border-slate-900/8 dark:border-white/8 bg-white/60 dark:bg-slate-950/40 px-2 py-1 text-[11px]"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">{wb.tier}</span>
                        <span className="font-mono text-[10.5px] text-slate-600 dark:text-slate-400">
                          {wb.annualUsdRange} ({wb.sharePct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {profile.demographics.regionalHubs.length > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  <span>
                    <strong className="font-medium text-slate-800 dark:text-slate-200">Regional Hubs: </strong>
                    {profile.demographics.regionalHubs.join(' · ')}
                  </span>
                </div>
              )}
            </div>

            {/* SUB-PANEL 4: PUBLIC SECTOR INTELLIGENCE */}
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-slate-900/45 p-3 space-y-3">
              <div>
                <h5 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Public Sector &amp; Automation Intelligence
                </h5>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {profile.publicSectorIntelligence.takeaway}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-lg border border-slate-900/8 dark:border-white/8 bg-white/70 dark:bg-slate-950/40 p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">GDP Share</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                    {profile.publicSectorIntelligence.gdpContributionPct !== null
                      ? `${profile.publicSectorIntelligence.gdpContributionPct.toFixed(1)}%`
                      : 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-900/8 dark:border-white/8 bg-white/70 dark:bg-slate-950/40 p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Unionization</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                    {profile.publicSectorIntelligence.unionizationRatePct !== null
                      ? `${profile.publicSectorIntelligence.unionizationRatePct.toFixed(0)}%`
                      : 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-900/8 dark:border-white/8 bg-white/70 dark:bg-slate-950/40 p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Remote / Hybrid</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                    {profile.publicSectorIntelligence.remoteWorkRatePct !== null
                      ? `${profile.publicSectorIntelligence.remoteWorkRatePct.toFixed(0)}%`
                      : 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-900/8 dark:border-white/8 bg-white/70 dark:bg-slate-950/40 p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Productivity</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate" title={profile.publicSectorIntelligence.productivityMetric}>
                    {profile.publicSectorIntelligence.productivityMetric}
                  </div>
                </div>
              </div>

              {/* AI Adoption vs Automation Exposure Meters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                      <Cpu className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span>Sector AI Adoption</span>
                    </span>
                    <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                      {profile.publicSectorIntelligence.aiAdoptionScore ?? '—'}/100
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-400"
                      style={{ width: `${profile.publicSectorIntelligence.aiAdoptionScore ?? 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                      <Briefcase className="h-3 w-3 text-amber-500" aria-hidden="true" />
                      <span>Automation Exposure</span>
                    </span>
                    <span className="font-mono font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                      {profile.publicSectorIntelligence.automationExposureScore ?? '—'}/100
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
                      style={{
                        width: `${profile.publicSectorIntelligence.automationExposureScore ?? 0}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Major Employers & Open Labor Demand */}
              {profile.publicSectorIntelligence.majorEmployers.length > 0 && (
                <div className="flex items-start gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                  <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-white">Major Employers: </strong>
                    {profile.publicSectorIntelligence.majorEmployers.join(', ')}
                  </span>
                </div>
              )}
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <strong className="font-semibold text-slate-800 dark:text-slate-200">Open Labor Demand: </strong>
                {profile.publicSectorIntelligence.openLaborDemand}
              </p>
            </div>

            {/* SUB-PANEL 5: DATA PROVENANCE & TIMESTAMPS */}
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/50 dark:bg-slate-900/35 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Data Provenance</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Updated {new Date(profile.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-slate-600 dark:text-slate-400">
                {profile.provenance.map((p, idx) => (
                  <span key={`${p.agency}-${idx}`}>
                    <strong className="font-medium text-slate-800 dark:text-slate-200">{p.agency}</strong> — {p.dataset} ({p.year})
                  </span>
                ))}
              </div>
              {profile.sources.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-900/8 dark:border-white/8 pt-1.5 text-[10.5px]">
                  {profile.sources.slice(0, 4).map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span className="truncate max-w-[160px]">{src.title}</span>
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
