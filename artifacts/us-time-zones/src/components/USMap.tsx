import { useState } from "react";
import { ComposableMap, Geographies, Geography, Annotation } from "react-simple-maps";
import { Phone, PhoneOff } from "lucide-react";

const GEO_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

type TzKey = "ET" | "CT" | "MT" | "PT" | "AKT" | "HT" | "AZT";

const STATE_TZ: Record<string, TzKey> = {
  "Alabama": "CT", "Alaska": "AKT", "Arizona": "AZT", "Arkansas": "CT",
  "California": "PT", "Colorado": "MT", "Connecticut": "ET", "Delaware": "ET",
  "Florida": "ET", "Georgia": "ET", "Hawaii": "HT", "Idaho": "MT",
  "Illinois": "CT", "Indiana": "ET", "Iowa": "CT", "Kansas": "CT",
  "Kentucky": "ET", "Louisiana": "CT", "Maine": "ET", "Maryland": "ET",
  "Massachusetts": "ET", "Michigan": "ET", "Minnesota": "CT", "Mississippi": "CT",
  "Missouri": "CT", "Montana": "MT", "Nebraska": "CT", "Nevada": "PT",
  "New Hampshire": "ET", "New Jersey": "ET", "New Mexico": "MT", "New York": "ET",
  "North Carolina": "ET", "North Dakota": "CT", "Ohio": "ET", "Oklahoma": "CT",
  "Oregon": "PT", "Pennsylvania": "ET", "Rhode Island": "ET", "South Carolina": "ET",
  "South Dakota": "CT", "Tennessee": "CT", "Texas": "CT", "Utah": "MT",
  "Vermont": "ET", "Virginia": "ET", "Washington": "PT", "West Virginia": "ET",
  "Wisconsin": "CT", "Wyoming": "MT",
};

const TZ_FILL: Record<TzKey, { default: string; hover: string; label: string }> = {
  ET:  { default: "#be3455", hover: "#e84a70", label: "Eastern"  },
  CT:  { default: "#b87a10", hover: "#e09a20", label: "Central"  },
  MT:  { default: "#2d8a55", hover: "#40b070", label: "Mountain" },
  PT:  { default: "#c05c15", hover: "#e07030", label: "Pacific"  },
  AKT: { default: "#1a6fa0", hover: "#2590cc", label: "Alaska"   },
  HT:  { default: "#6a3aaa", hover: "#8a4edd", label: "Hawaii"   },
  AZT: { default: "#1a8a80", hover: "#25aaa0", label: "AZ (no DST)" },
};

type USMapProps = {
  now: Date;
  use24Hour: boolean;
};

function formatTimeInZone(date: Date, iana: string, use24h: boolean): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  }).format(date);
}

const TZ_IANA: Record<TzKey, string> = {
  ET:  "America/New_York",
  CT:  "America/Chicago",
  MT:  "America/Denver",
  PT:  "America/Los_Angeles",
  AKT: "America/Anchorage",
  HT:  "Pacific/Honolulu",
  AZT: "America/Phoenix",
};

function isSafe(date: Date, iana: string): boolean {
  const h = parseInt(
    new Intl.DateTimeFormat("en-US", { timeZone: iana, hour: "numeric", hour12: false }).format(date)
  ) % 24;
  return h >= 8 && h < 20;
}

type TooltipState = {
  name: string;
  tz: TzKey;
  x: number;
  y: number;
} | null;

export default function USMap({ now, use24Hour }: USMapProps) {
  const [tooltip, setTooltip] = useState<TooltipState>(null);

  return (
    <div className="relative w-full" data-testid="us-geographic-map">
      {/* Timezone legend */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(Object.entries(TZ_FILL) as [TzKey, typeof TZ_FILL[TzKey]][]).map(([key, val]) => {
          const iana = TZ_IANA[key];
          const timeStr = formatTimeInZone(now, iana, use24Hour);
          const safe = isSafe(now, iana);
          return (
            <div
              key={key}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
              style={{ backgroundColor: val.default }}
            >
              <span>{val.label}</span>
              <span className="font-mono opacity-90">{timeStr}</span>
              {safe
                ? <Phone className="w-3 h-3 opacity-80" />
                : <PhoneOff className="w-3 h-3 opacity-80" />}
            </div>
          );
        })}
      </div>

      {/* Map container */}
      <div className="bg-[#0a1628] rounded-2xl border border-border overflow-hidden relative">
        <ComposableMap
          projection="geoAlbersUsa"
          projectionConfig={{ scale: 1000 }}
          width={980}
          height={560}
          style={{ width: "100%", height: "auto", display: "block" }}
        >
          <Geographies geography={GEO_URL}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const name: string = geo.properties.name;
                const tz: TzKey = STATE_TZ[name] || "ET";
                const fill = TZ_FILL[tz];
                const iana = TZ_IANA[tz];
                const safe = isSafe(now, iana);

                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    data-testid={`geo-state-${name?.replace(/\s+/g, "-").toLowerCase()}`}
                    fill={fill.default}
                    stroke="#0a1628"
                    strokeWidth={0.8}
                    style={{
                      default: { fill: fill.default, outline: "none" },
                      hover: {
                        fill: fill.hover,
                        outline: "none",
                        cursor: "pointer",
                        filter: "brightness(1.15)",
                      },
                      pressed: { fill: fill.hover, outline: "none" },
                    }}
                    onMouseEnter={(e) => {
                      const rect = (e.target as SVGElement).closest("svg")!.getBoundingClientRect();
                      setTooltip({
                        name,
                        tz,
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                      });
                    }}
                    onMouseMove={(e) => {
                      const rect = (e.target as SVGElement).closest("svg")!.getBoundingClientRect();
                      setTooltip(prev =>
                        prev ? { ...prev, x: e.clientX - rect.left, y: e.clientY - rect.top } : prev
                      );
                    }}
                    onMouseLeave={() => setTooltip(null)}
                    aria-label={name}
                  />
                );
              })
            }
          </Geographies>

          {/* Alaska and Hawaii labels (they render separately via AlbersUsa projection) */}
          <Annotation subject={[-153, 64]} dx={0} dy={0} connectorProps={{}}>
            <text
              textAnchor="middle"
              style={{ fontFamily: "sans-serif", fontSize: 8, fill: "#ffffff99", pointerEvents: "none" }}
            >
              AK
            </text>
          </Annotation>
        </ComposableMap>

        {/* Hover tooltip */}
        {tooltip && (() => {
          const iana = TZ_IANA[tooltip.tz];
          const timeStr = formatTimeInZone(now, iana, use24Hour);
          const safe = isSafe(now, iana);
          const fill = TZ_FILL[tooltip.tz];
          return (
            <div
              className="absolute z-20 pointer-events-none rounded-xl border border-white/10 shadow-2xl px-4 py-3 text-sm min-w-[180px]"
              style={{
                left: Math.min(tooltip.x + 12, 700),
                top: Math.max(tooltip.y - 80, 8),
                backgroundColor: "#0f1f38",
              }}
            >
              <div className="font-bold text-white mb-1">{tooltip.name}</div>
              <div
                className="inline-block text-xs font-semibold px-2 py-0.5 rounded mb-2 text-white"
                style={{ backgroundColor: fill.default }}
              >
                {fill.label} Time
              </div>
              <div className="font-mono text-xl font-bold text-white">{timeStr}</div>
              <div className={`flex items-center gap-1.5 mt-1.5 text-xs font-semibold ${safe ? "text-green-400" : "text-red-400"}`}>
                {safe ? <Phone className="w-3 h-3" /> : <PhoneOff className="w-3 h-3" />}
                {safe ? "Safe to Call" : "Do Not Call"}
              </div>
            </div>
          );
        })()}

        <p className="text-xs text-center text-white/30 pb-3">
          Hover over any state to see its current time and calling status
        </p>
      </div>
    </div>
  );
}
