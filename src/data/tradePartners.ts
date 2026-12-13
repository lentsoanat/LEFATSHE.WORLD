/**
 * Top goods-export partners, cached locally so the atlas stays keyless.
 * Shares are rounded from public UN Comtrade country profiles (no API key).
 */
export interface TradePartnerShare {
  iso3: string;
  sharePct: number;
}

const TRADE_PARTNERS: Record<string, TradePartnerShare[]> = {
  USA: [
    { iso3: 'CAN', sharePct: 17 },
    { iso3: 'MEX', sharePct: 16 },
    { iso3: 'CHN', sharePct: 7 },
  ],
  CHN: [
    { iso3: 'USA', sharePct: 15 },
    { iso3: 'HKG', sharePct: 8 },
    { iso3: 'JPN', sharePct: 5 },
  ],
  DEU: [
    { iso3: 'USA', sharePct: 10 },
    { iso3: 'FRA', sharePct: 8 },
    { iso3: 'NLD', sharePct: 7 },
  ],
  JPN: [
    { iso3: 'CHN', sharePct: 22 },
    { iso3: 'USA', sharePct: 20 },
    { iso3: 'KOR', sharePct: 7 },
  ],
  IND: [
    { iso3: 'USA', sharePct: 18 },
    { iso3: 'ARE', sharePct: 8 },
    { iso3: 'NLD', sharePct: 5 },
  ],
  BRA: [
    { iso3: 'CHN', sharePct: 30 },
    { iso3: 'USA', sharePct: 11 },
    { iso3: 'ARG', sharePct: 5 },
  ],
  ZAF: [
    { iso3: 'CHN', sharePct: 12 },
    { iso3: 'USA', sharePct: 9 },
    { iso3: 'DEU', sharePct: 7 },
  ],
  NGA: [
    { iso3: 'IND', sharePct: 16 },
    { iso3: 'ESP', sharePct: 12 },
    { iso3: 'CHN', sharePct: 8 },
  ],
  KEN: [
    { iso3: 'UGA', sharePct: 12 },
    { iso3: 'USA', sharePct: 8 },
    { iso3: 'NLD', sharePct: 7 },
  ],
  EGY: [
    { iso3: 'TUR', sharePct: 9 },
    { iso3: 'ITA', sharePct: 7 },
    { iso3: 'USA', sharePct: 6 },
  ],
  COD: [
    { iso3: 'CHN', sharePct: 41 },
    { iso3: 'ZAF', sharePct: 11 },
    { iso3: 'ARE', sharePct: 7 },
  ],
  GBR: [
    { iso3: 'USA', sharePct: 13 },
    { iso3: 'DEU', sharePct: 9 },
    { iso3: 'NLD', sharePct: 8 },
  ],
  FRA: [
    { iso3: 'DEU', sharePct: 14 },
    { iso3: 'ITA', sharePct: 8 },
    { iso3: 'USA', sharePct: 8 },
  ],
  CAN: [
    { iso3: 'USA', sharePct: 77 },
    { iso3: 'CHN', sharePct: 4 },
    { iso3: 'GBR', sharePct: 3 },
  ],
  MEX: [
    { iso3: 'USA', sharePct: 80 },
    { iso3: 'CAN', sharePct: 3 },
    { iso3: 'CHN', sharePct: 2 },
  ],
  AUS: [
    { iso3: 'CHN', sharePct: 33 },
    { iso3: 'JPN', sharePct: 12 },
    { iso3: 'KOR', sharePct: 7 },
  ],
};

export function tradePartnersFor(iso3: string): TradePartnerShare[] {
  return TRADE_PARTNERS[iso3.toUpperCase()] ?? [];
}
