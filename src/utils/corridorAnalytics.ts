import {
  GLOBAL_AIR_ROUTES,
  GLOBAL_INTERNET_CABLES,
  GLOBAL_RAIL_CORRIDORS,
  GLOBAL_SHIPPING_LANES,
} from '../data/globalFlows';
import type {
  CorridorCommoditySlice,
  FlowCorridor,
  FlowModalityKind,
  MapParticleLayers,
} from '../types/atlas';

export interface ActiveCorridorsSummary {
  totalChannels: number;
  totalAnnualTradeBillions: number;
  byModality: Record<
    FlowModalityKind,
    { count: number; annualTradeBillions: number }
  >;
  topCommodityCategories: Array<{
    category: CorridorCommoditySlice['category'];
    estimatedBillions: number;
    sharePct: number;
  }>;
}

export function getActiveCorridors(layers: MapParticleLayers): FlowCorridor[] {
  const active: FlowCorridor[] = [];
  if (layers.shippingLanes) active.push(...GLOBAL_SHIPPING_LANES);
  if (layers.airRoutes) active.push(...GLOBAL_AIR_ROUTES);
  if (layers.railCorridors) active.push(...GLOBAL_RAIL_CORRIDORS);
  if (layers.internetCables) active.push(...GLOBAL_INTERNET_CABLES);
  return active;
}

export function summarizeActiveCorridors(
  layers: MapParticleLayers
): ActiveCorridorsSummary {
  const active = getActiveCorridors(layers);
  const byModality: ActiveCorridorsSummary['byModality'] = {
    shipping: { count: 0, annualTradeBillions: 0 },
    air: { count: 0, annualTradeBillions: 0 },
    rail: { count: 0, annualTradeBillions: 0 },
    cable: { count: 0, annualTradeBillions: 0 },
  };

  const categoryTotals = new Map<CorridorCommoditySlice['category'], number>();
  let totalAnnualTradeBillions = 0;

  for (const corridor of active) {
    totalAnnualTradeBillions += corridor.annualTradeValueUsdBillions;
    byModality[corridor.kind].count += 1;
    byModality[corridor.kind].annualTradeBillions += corridor.annualTradeValueUsdBillions;

    for (const slice of corridor.commodities) {
      const valueB = (corridor.annualTradeValueUsdBillions * slice.sharePct) / 100;
      categoryTotals.set(
        slice.category,
        (categoryTotals.get(slice.category) ?? 0) + valueB
      );
    }
  }

  const topCommodityCategories = Array.from(categoryTotals.entries())
    .map(([category, estimatedBillions]) => ({
      category,
      estimatedBillions: Math.round(estimatedBillions),
      sharePct:
        totalAnnualTradeBillions > 0
          ? Number(((estimatedBillions / totalAnnualTradeBillions) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.estimatedBillions - a.estimatedBillions);

  return {
    totalChannels: active.length,
    totalAnnualTradeBillions: Math.round(totalAnnualTradeBillions),
    byModality,
    topCommodityCategories,
  };
}

export function formatTradeBillions(usdBillions: number): string {
  if (!Number.isFinite(usdBillions) || usdBillions <= 0) return '$0 / yr';
  if (usdBillions >= 1000) {
    return `$${(usdBillions / 1000).toFixed(2)}T / yr`;
  }
  return `$${Math.round(usdBillions).toLocaleString('en-US')}B / yr`;
}
