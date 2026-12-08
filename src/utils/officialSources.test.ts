import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  CountryLiveFeedItem,
  CountryMetadata,
  CountryOfficialStatsPayload,
} from '../types/atlas';
import { DATA_NA_LABEL } from './atlasMath';
import {
  buildMergedCountryLiveFeed,
  classifyFeedHeadlineTarget,
  findOfficialMetric,
  formatOfficialMetricValue,
  formatSourceCredit,
  getIndicatorSourceMeta,
} from './officialSources';

const SAMPLE_COUNTRY: CountryMetadata = {
  cca3: 'KEN',
  cca2: 'KE',
  ccn3: '404',
  name: 'Kenya',
  officialName: 'Republic of Kenya',
  capital: 'Nairobi',
  region: 'Africa',
  subregion: 'Eastern Africa',
  africaSubregion: 'East Africa',
  isSovereignAfrica: true,
  flagSvg: '',
  flagPng: '',
  flagAlt: 'Flag of Kenya',
  latlng: [-1.29, 36.82],
  areaKm2: 580367,
  borders: ['ETH', 'SOM', 'SSD', 'TZA', 'UGA'],
  currencies: [{ code: 'KES', name: 'Kenyan shilling', symbol: 'Sh' }],
  languages: ['English', 'Swahili'],
  unMember: true,
  landlocked: false,
  callingCode: '+254',
  demonym: 'Kenyan',
};

test('DATA_NA_LABEL explicitly states Data not available', () => {
  assert.equal(DATA_NA_LABEL, 'Data not available');
});

test('getIndicatorSourceMeta resolves true originating organizations beyond World Bank', () => {
  const unemp = getIndicatorSourceMeta('SL.UEM.TOTL.ZS');
  assert.equal(unemp.shortOrg, 'ILO (ILOSTAT)');

  const literacy = getIndicatorSourceMeta('SE.ADT.LITR.ZS');
  assert.equal(literacy.shortOrg, 'UNESCO (UIS)');

  const health = getIndicatorSourceMeta('SH.XPD.CHEX.GD.ZS');
  assert.equal(health.shortOrg, 'WHO (GHED)');

  const internet = getIndicatorSourceMeta('IT.NET.USER.ZS');
  assert.equal(internet.shortOrg, 'UN ITU / World Bank');

  const co2 = getIndicatorSourceMeta('EN.GHG.CO2.PC.CE.AR5');
  assert.equal(co2.shortOrg, 'EDGAR / IPCC');

  const pop = getIndicatorSourceMeta('SP.POP.TOTL');
  assert.equal(pop.shortOrg, 'UN Pop. Div. / WB');
});

test('formatSourceCredit includes organization name and collection year or label', () => {
  assert.equal(formatSourceCredit('WHO GHO', 2023), 'WHO GHO · Collected 2023');
  assert.equal(formatSourceCredit('IMF WEO', '2025'), 'IMF WEO · Collected 2025');
  assert.equal(
    formatSourceCredit('Open-Meteo WMO', 'Live observation'),
    'Open-Meteo WMO · Live observation'
  );
  assert.equal(formatSourceCredit('UNSD', null), 'UNSD');
});

test('formatOfficialMetricValue formats units accurately and returns null for missing values', () => {
  assert.equal(formatOfficialMetricValue(null, '%'), null);
  assert.equal(formatOfficialMetricValue(undefined, 'years'), null);
  assert.equal(formatOfficialMetricValue(63.45, 'years'), '63.5 yrs');
  assert.equal(formatOfficialMetricValue(14.2, 'per_10k'), '14.2 / 10k');
  assert.equal(formatOfficialMetricValue(4.8, 'signed_%'), '+4.8%');
  assert.equal(formatOfficialMetricValue(-1.2, 'signed_%'), '-1.2%');
  assert.equal(formatOfficialMetricValue(58.4, 'index_100'), '58 / 100');
});

test('classifyFeedHeadlineTarget routes subject headlines to the right drawer tab and sector', () => {
  const health = classifyFeedHeadlineTarget('WHO expands malaria vaccination clinics across Kenya');
  assert.equal(health.subject, 'health-un');
  assert.equal(health.targetTab, 'macro');

  const ai = classifyFeedHeadlineTarget('Nairobi AI startup ecosystem raises record cloud funding');
  assert.equal(ai.subject, 'ai-trends');
  assert.equal(ai.targetTab, 'ai-trends');

  const energy = classifyFeedHeadlineTarget('Geothermal power and solar grid expansion announced');
  assert.equal(energy.subject, 'sectors');
  assert.equal(energy.targetTab, 'sectors');
  assert.equal(energy.targetSectorId, 'energy');

  const labor = classifyFeedHeadlineTarget('ILO reports youth employment gains and wage growth');
  assert.equal(labor.subject, 'labor');
  assert.equal(labor.targetTab, 'labor');

  const relief = classifyFeedHeadlineTarget('UN OCHA ReliefWeb food security and humanitarian update');
  assert.equal(relief.subject, 'human-interest');
  assert.equal(relief.targetTab, 'human-interest');

  const tourism = classifyFeedHeadlineTarget('Morocco launches new UNESCO eco-tourism safari routes');
  assert.equal(tourism.subject, 'tourism');
  assert.equal(tourism.targetTab, 'sectors');
  assert.equal(tourism.targetSectorId, 'tourism');

  const leisure = classifyFeedHeadlineTarget('Cape Town summer jazz festival and street food showcase');
  assert.equal(leisure.subject, 'leisure');
  assert.equal(leisure.targetTab, 'human-interest');

  const social = classifyFeedHeadlineTarget('Lagos TikTok creators go viral with daily street style trends');
  assert.equal(social.subject, 'social');
  assert.equal(social.targetTab, 'ai-trends');

  const sports = classifyFeedHeadlineTarget('Springboks rugby stadium match draws record crowd');
  assert.equal(sports.subject, 'sports');
  assert.equal(sports.targetTab, 'human-interest');
});

test('buildMergedCountryLiveFeed merges server headlines with WHO, IMF, UNSD, ILO and weather data', () => {
  const officialStats: CountryOfficialStatsPayload = {
    iso3: 'KEN',
    m49Code: '404',
    fetchedAt: '2026-12-05T10:00:00.000Z',
    agencies: [
      {
        id: 'WHO',
        name: 'World Health Organization',
        shortName: 'WHO GHO',
        status: 'ok',
        metricsFound: 1,
        sourceUrl: 'https://www.who.int/data/gho',
      },
      {
        id: 'IMF',
        name: 'International Monetary Fund',
        shortName: 'IMF WEO',
        status: 'ok',
        metricsFound: 1,
        sourceUrl: 'https://www.imf.org/external/datamapper/',
      },
    ],
    metrics: [
      {
        id: 'who_life_expectancy',
        label: 'Life Expectancy at Birth',
        domain: 'health',
        agency: 'World Health Organization',
        agencyShort: 'WHO GHO',
        dataset: 'Global Health Observatory',
        indicatorCode: 'WHOSIS_000001',
        sourceUrl: 'https://www.who.int/data/gho',
        value: 63.6,
        displayValue: '63.6 yrs',
        unit: 'years',
        collectedYear: 2022,
        collectedDateLabel: '2022',
      },
      {
        id: 'imf_real_gdp_growth',
        label: 'Real GDP Growth (IMF)',
        domain: 'fiscal',
        agency: 'International Monetary Fund',
        agencyShort: 'IMF WEO',
        dataset: 'World Economic Outlook',
        indicatorCode: 'NGDP_RPCH',
        sourceUrl: 'https://www.imf.org/external/datamapper/',
        value: 5.1,
        displayValue: '+5.1%',
        unit: 'signed_%',
        collectedYear: 2025,
        collectedDateLabel: '2025',
      },
    ],
  };

  assert.equal(findOfficialMetric(officialStats, 'who_life_expectancy')?.collectedYear, 2022);
  assert.equal(findOfficialMetric(officialStats, 'missing_id'), null);

  const serverItems: CountryLiveFeedItem[] = [
    {
      id: 'srv-1',
      subject: 'ai-trends',
      subjectLabel: 'AI & Tech',
      headline: 'Kenya unveils new national AI research hub',
      sourceName: 'Reuters',
      collectedAtLabel: '2h ago',
      targetTab: 'ai-trends',
      kind: 'news',
    },
  ];

  const merged = buildMergedCountryLiveFeed({
    country: SAMPLE_COUNTRY,
    serverItems,
    officialStats,
    indicators: null,
    overview: {
      gdp: { year: 2024, value: 116_000_000_000 },
      population: { year: 2024, value: 56_000_000 },
      gdpPerCapita: { year: 2024, value: 2070 },
      gdpGrowth: { year: 2024, value: 4.9 },
      unemployment: { year: 2024, value: 5.6 },
      youthUnemployment: { year: 2024, value: 12.2 },
      laborParticipation: { year: 2024, value: 73.1 },
      youthShare: { year: 2024, value: 38.4 },
    },
    dossier: {
      iso3: 'KEN',
      wikipedia: null,
      weather: {
        temperatureC: 23.4,
        humidityPct: 62,
        windKmh: 11,
        weatherCode: 1,
        observedAt: '2026-12-05T10:00:00Z',
      },
      fetchedAt: '2026-12-05T10:00:00Z',
    },
    nearbyDisruptions: [],
  });

  assert.ok(merged.length >= 6);
  assert.equal(merged[0].id, 'srv-1');
  assert.ok(
    merged.some((item) => item.sourceName === 'WHO GHO' && item.collectedAtLabel === 'Collected 2022')
  );
  assert.ok(
    merged.some((item) => item.sourceName === 'IMF WEO' && item.collectedAtLabel === 'Collected 2025')
  );
  assert.ok(
    merged.some((item) => item.sourceName === 'ILO (ILOSTAT)' && item.targetTab === 'labor')
  );
  assert.ok(
    merged.some((item) => item.sourceName === 'Open-Meteo WMO' && item.subject === 'weather')
  );
});
