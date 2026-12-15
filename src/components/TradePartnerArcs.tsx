interface TradeArcPartner {
  iso3: string;
  name: string;
  sharePct: number;
  lon: number;
  lat: number;
}

interface TradePartnerArcsProps {
  originName: string;
  originLon: number;
  originLat: number;
  partners: TradeArcPartner[];
  project: (lonLat: [number, number]) => [number, number] | null;
}

/** Screen-space arcs from a country to its top export partners. */
export function TradePartnerArcs({
  originName,
  originLon,
  originLat,
  partners,
  project,
}: TradePartnerArcsProps) {
  const start = project([originLon, originLat]);
  if (!start || !Number.isFinite(start[0]) || !Number.isFinite(start[1]) || partners.length === 0) {
    return null;
  }

  return (
    <g
      data-testid="trade-partner-arcs"
      aria-label={`Top export partners of ${originName}`}
      pointerEvents="none"
    >
      {partners.map((partner) => {
        const end = project([partner.lon, partner.lat]);
        if (!end || !Number.isFinite(end[0]) || !Number.isFinite(end[1])) return null;
        const midX = (start[0] + end[0]) / 2;
        const midY = Math.min(start[1], end[1]) - 28 - partner.sharePct * 0.35;
        return (
          <g key={partner.iso3}>
            <path
              d={`M ${start[0].toFixed(1)} ${start[1].toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${end[0].toFixed(1)} ${end[1].toFixed(1)}`}
              fill="none"
              stroke="#22d3ee"
              strokeWidth={Math.max(1.2, partner.sharePct / 18)}
              strokeOpacity={0.85}
            />
            <circle cx={end[0]} cy={end[1]} r={3.2} fill="#67e8f9" />
          </g>
        );
      })}
    </g>
  );
}
