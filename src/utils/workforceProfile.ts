import type { IndustrySectorId, SectorWorkforceProfile } from '../types/atlas.ts';

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/** Accept only a complete workforce payload. A 4xx/5xx body or a partial object stays out of the UI. */
export function normalizeWorkforceProfile(input: unknown): SectorWorkforceProfile | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<SectorWorkforceProfile>;
  if (!raw.workforceScale || !raw.ageDistribution || !raw.demographics || !raw.publicSectorIntelligence) {
    return null;
  }
  const scale = raw.workforceScale;
  const age = raw.ageDistribution;
  const demo = raw.demographics;
  const intel = raw.publicSectorIntelligence;
  const brackets = Array.isArray(age.brackets) ? age.brackets : [];
  return {
    iso3: text(raw.iso3, ''),
    countryName: text(raw.countryName, ''),
    sectorId: (raw.sectorId ?? 'all') as IndustrySectorId,
    sectorLabel: text(raw.sectorLabel, 'Sector'),
    workforceScale: {
      totalWorkers: finiteOrNull(scale.totalWorkers),
      totalWorkersDisplay: text(scale.totalWorkersDisplay, 'Not published'),
      pctOfLaborForce: finiteOrNull(scale.pctOfLaborForce),
      yoyEmploymentGrowthPct: finiteOrNull(scale.yoyEmploymentGrowthPct),
      takeaway: text(scale.takeaway, 'Employment share was not published for this sector.'),
    },
    ageDistribution: {
      medianAge: finiteOrNull(age.medianAge),
      brackets: brackets
        .filter((row) => row && typeof row.bracket === 'string')
        .map((row) => ({
          bracket: row.bracket,
          sharePct: finiteOrNull(row.sharePct) ?? 0,
          estimatedWorkers: finiteOrNull(row.estimatedWorkers),
        })),
      takeaway: text(age.takeaway, 'A sector age split is not in the free employment series.'),
    },
    demographics: {
      femalePct: finiteOrNull(demo.femalePct),
      malePct: finiteOrNull(demo.malePct),
      urbanPct: finiteOrNull(demo.urbanPct),
      ruralPct: finiteOrNull(demo.ruralPct),
      regionalHubs: Array.isArray(demo.regionalHubs)
        ? demo.regionalHubs.filter((hub): hub is string => typeof hub === 'string')
        : [],
      education: Array.isArray(demo.education)
        ? demo.education
            .filter((row) => row && typeof row.level === 'string')
            .map((row) => ({ level: row.level, sharePct: finiteOrNull(row.sharePct) ?? 0 }))
        : [],
      wageBrackets: Array.isArray(demo.wageBrackets)
        ? demo.wageBrackets
            .filter((row) => row && typeof row.tier === 'string')
            .map((row) => ({
              tier: row.tier,
              annualUsdRange: text(row.annualUsdRange, 'Not published'),
              sharePct: finiteOrNull(row.sharePct) ?? 0,
            }))
        : [],
      medianAnnualWageUsd: text(demo.medianAnnualWageUsd, 'Not published'),
      takeaway: text(demo.takeaway, 'National figures only. A sector survey was not returned.'),
    },
    publicSectorIntelligence: {
      gdpContributionPct: finiteOrNull(intel.gdpContributionPct),
      productivityMetric: text(intel.productivityMetric, 'Not published'),
      aiAdoptionScore: finiteOrNull(intel.aiAdoptionScore),
      automationExposureScore: finiteOrNull(intel.automationExposureScore),
      unionizationRatePct: finiteOrNull(intel.unionizationRatePct),
      remoteWorkRatePct: finiteOrNull(intel.remoteWorkRatePct),
      majorEmployers: Array.isArray(intel.majorEmployers)
        ? intel.majorEmployers.filter((name): name is string => typeof name === 'string')
        : [],
      openLaborDemand: text(intel.openLaborDemand, 'Not published'),
      takeaway: text(intel.takeaway, 'No sector productivity series was returned.'),
    },
    provenance: Array.isArray(raw.provenance) ? raw.provenance : [],
    sources: Array.isArray(raw.sources) ? raw.sources : [],
    generatedAt: text(raw.generatedAt, new Date(0).toISOString()),
  };
}
