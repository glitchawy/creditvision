import { useState } from "react";
import { ComposableMap, Geographies, Geography, Marker } from "react-simple-maps";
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

const STATE_ABBR: Record<string, string> = {
  "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR",
  "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE",
  "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID",
  "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS",
  "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD",
  "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS",
  "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
  "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK",
  "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT",
  "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
  "Wisconsin": "WI", "Wyoming": "WY",
};

// [longitude, latitude] centroids for each state
const STATE_CENTROIDS: Record<string, [number, number]> = {
  "Alabama":        [-86.7,  32.7],
  "Alaska":         [-153.4, 64.2],
  "Arizona":        [-111.1, 34.3],
  "Arkansas":       [-92.2,  34.9],
  "California":     [-119.5, 37.2],
  "Colorado":       [-105.5, 39.0],
  "Connecticut":    [-72.7,  41.6],
  "Delaware":       [-75.5,  39.0],
  "Florida":        [-81.6,  27.8],
  "Georgia":        [-83.4,  32.7],
  "Hawaii":         [-156.5, 20.2],
  "Idaho":          [-114.5, 44.2],
  "Illinois":       [-89.2,  40.0],
  "Indiana":        [-86.3,  40.0],
  "Iowa":           [-93.1,  42.1],
  "Kansas":         [-98.4,  38.5],
  "Kentucky":       [-85.3,  37.5],
  "Louisiana":      [-91.8,  30.9],
  "Maine":          [-69.0,  45.4],
  "Maryland":       [-76.6,  39.0],
  "Massachusetts":  [-71.5,  42.3],
  "Michigan":       [-84.5,  44.2],
  "Minnesota":      [-94.3,  46.3],
  "Mississippi":    [-89.7,  32.7],
  "Missouri":       [-92.5,  38.5],
  "Montana":        [-110.5, 47.0],
  "Nebraska":       [-99.9,  41.5],
  "Nevada":         [-116.6, 39.9],
  "New Hampshire":  [-71.6,  43.7],
  "New Jersey":     [-74.5,  40.1],
  "New Mexico":     [-106.1, 34.4],
  "New York":       [-75.5,  43.0],
  "North Carolina": [-79.4,  35.6],
  "North Dakota":   [-100.3, 47.5],
  "Ohio":           [-82.8,  40.3],
  "Oklahoma":       [-97.5,  35.5],
  "Oregon":         [-120.5, 44.0],
  "Pennsylvania":   [-77.2,  40.9],
  "Rhode Island":   [-71.5,  41.7],
  "South Carolina": [-80.9,  33.9],
  "South Dakota":   [-100.2, 44.4],
  "Tennessee":      [-86.3,  35.8],
  "Texas":          [-99.3,  31.5],
  "Utah":           [-111.1, 39.3],
  "Vermont":        [-72.6,  44.0],
  "Virginia":       [-78.2,  37.5],
  "Washington":     [-120.7, 47.4],
  "West Virginia":  [-80.5,  38.6],
  "Wisconsin":      [-89.6,  44.5],
  "Wyoming":        [-107.6, 43.0],
};

// States too small to show full label — only abbreviation + dot
const TINY_STATES = new Set(["CT", "RI", "DE", "NJ", "MD", "DC", "NH", "VT", "MA"]);

const TZ_FILL: Record<TzKey, { default: string; hover: string; label: string }> = {
  ET:  { default: "#be3455", hover: "#e84a70", label: "Eastern"  },
  CT:  { default: "#b87a10", hover: "#e09a20", label: "Central"  },
  MT:  { default: "#2d8a55", hover: "#40b070", label: "Mountain" },
  PT:  { default: "#c05c15", hover: "#e07030", label: "Pacific"  },
  AKT: { default: "#1a6fa0", hover: "#2590cc", label: "Alaska"   },
  HT:  { default: "#6a3aaa", hover: "#8a4edd", label: "Hawaii"   },
  AZT: { default: "#1a8a80", hover: "#25aaa0", label: "AZ (no DST)" },
};

const TZ_IANA: Record<TzKey, string> = {
  ET:  "America/New_York",
  CT:  "America/Chicago",
  MT:  "America/Denver",
  PT:  "America/Los_Angeles",
  AKT: "America/Anchorage",
  HT:  "Pacific/Honolulu",
  AZT: "America/Phoenix",
};

function formatTimeCompact(date: Date, iana: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const h = parts.find(p => p.type === "hour")?.value || "";
  const m = parts.find(p => p.type === "minute")?.value || "";
  const period = (parts.find(p => p.type === "dayPeriod")?.value || "").toLowerCase().replace("m", "");
  return `${h}:${m}${period}`;
}

function formatTimeInZone(date: Date, iana: string, use24h: boolean): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  }).format(date);
}

function isSafe(date: Date, iana: string): boolean {
  const h = parseInt(
    new Intl.DateTimeFormat("en-US", { timeZone: iana, hour: "numeric", hour12: false }).format(date)
  ) % 24;
  return h >= 8 && h < 21;
}

type TooltipState = { name: string; tz: TzKey; x: number; y: number } | null;

type USMapProps = { now: Date; use24Hour: boolean; highlightState?: string };

export default function USMap({ now, use24Hour, highlightState }: USMapProps) {
  const [tooltip, setTooltip] = useState<TooltipState>(null);

  return (
    <div className="relative w-full" data-testid="us-geographic-map">
      {/* Legend */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(Object.entries(TZ_FILL) as [TzKey, typeof TZ_FILL[TzKey]][]).map(([key, val]) => {
          const iana = TZ_IANA[key];
          const timeStr = formatTimeInZone(now, iana, use24Hour);
          const safe = isSafe(now, iana);
          return (
            <div key={key} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-white" style={{ backgroundColor: val.default }}>
              <span>{val.label}</span>
              <span className="font-mono opacity-90">{timeStr}</span>
              {safe ? <Phone className="w-3 h-3 opacity-80" /> : <PhoneOff className="w-3 h-3 opacity-80" />}
            </div>
          );
        })}
      </div>

      {/* Map */}
      <div className="bg-[#0a1628] rounded-2xl border border-border overflow-hidden relative">
        <ComposableMap
          projection="geoAlbersUsa"
          projectionConfig={{ scale: 1000 }}
          width={980}
          height={560}
          style={{ width: "100%", height: "auto", display: "block" }}
        >
          {/* State shapes */}
          <Geographies geography={GEO_URL}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const name: string = geo.properties.name;
                const tz: TzKey = STATE_TZ[name] || "ET";
                const fill = TZ_FILL[tz];
                const dimmed = !!highlightState && name !== highlightState;
                const stateFill = dimmed ? "#111c30" : fill.default;
                const stateHover = dimmed ? "#111c30" : fill.hover;
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={stateFill}
                    stroke="#0a1628"
                    strokeWidth={0.8}
                    style={{
                      default: { fill: stateFill, outline: "none", opacity: dimmed ? 0.4 : 1 },
                      hover: { fill: stateHover, outline: "none", cursor: dimmed ? "default" : "pointer", opacity: dimmed ? 0.4 : 1 },
                      pressed: { fill: stateHover, outline: "none" },
                    }}
                    onMouseEnter={(e) => {
                      if (dimmed) return;
                      const rect = (e.target as SVGElement).closest("svg")!.getBoundingClientRect();
                      setTooltip({ name, tz, x: e.clientX - rect.left, y: e.clientY - rect.top });
                    }}
                    onMouseMove={(e) => {
                      if (dimmed) return;
                      const rect = (e.target as SVGElement).closest("svg")!.getBoundingClientRect();
                      setTooltip(prev => prev ? { ...prev, x: e.clientX - rect.left, y: e.clientY - rect.top } : prev);
                    }}
                    onMouseLeave={() => setTooltip(null)}
                  />
                );
              })
            }
          </Geographies>

          {/* State labels — rendered on top of shapes */}
          {Object.entries(STATE_CENTROIDS).map(([name, coords]) => {
            const tz = STATE_TZ[name];
            if (!tz) return null;
            const abbr = STATE_ABBR[name] || name.slice(0, 2).toUpperCase();
            const iana = TZ_IANA[tz];
            const safe = isSafe(now, iana);
            const isTiny = TINY_STATES.has(abbr);
            const timeStr = formatTimeCompact(now, iana);
            const dotColor = safe ? "#4ade80" : "#f87171";
            const dimmed = !!highlightState && name !== highlightState;

            if (isTiny) {
              return (
                <Marker key={name} coordinates={coords}>
                  <g opacity={dimmed ? 0 : 1}>
                    <text
                      textAnchor="middle"
                      dy="-2"
                      style={{ fontFamily: "sans-serif", fontSize: 7, fontWeight: "bold", fill: "#ffffff", pointerEvents: "none", userSelect: "none" }}
                    >
                      {abbr}
                    </text>
                    <circle cx={0} cy={5} r={3} fill={dotColor} style={{ pointerEvents: "none" }} />
                  </g>
                </Marker>
              );
            }

            return (
              <Marker key={name} coordinates={coords}>
                <g opacity={dimmed ? 0 : 1}>
                  {/* Abbreviation */}
                  <text
                    textAnchor="middle"
                    dy="-10"
                    style={{ fontFamily: "sans-serif", fontSize: 9, fontWeight: "bold", fill: "#ffffff", pointerEvents: "none", userSelect: "none" }}
                  >
                    {abbr}
                  </text>
                  {/* Time */}
                  <text
                    textAnchor="middle"
                    dy="1"
                    style={{ fontFamily: "monospace", fontSize: 7.5, fill: "rgba(255,255,255,0.88)", pointerEvents: "none", userSelect: "none" }}
                  >
                    {timeStr}
                  </text>
                  {/* Safe-to-call dot */}
                  <circle cx={0} cy={9} r={3.5} fill={dotColor} style={{ pointerEvents: "none" }} />
                </g>
              </Marker>
            );
          })}
        </ComposableMap>

        {/* Hover tooltip */}
        {tooltip && (() => {
          const iana = TZ_IANA[tooltip.tz];
          const timeStr = formatTimeInZone(now, iana, use24Hour);
          const safe = isSafe(now, iana);
          const fill = TZ_FILL[tooltip.tz];
          return (
            <div
              className="absolute z-20 pointer-events-none rounded-xl border border-white/10 shadow-2xl px-4 py-3 text-sm min-w-[170px]"
              style={{ left: Math.min(tooltip.x + 14, 680), top: Math.max(tooltip.y - 90, 8), backgroundColor: "#0f1f38" }}
            >
              <div className="font-bold text-white mb-1">{tooltip.name}</div>
              <div className="inline-block text-xs font-semibold px-2 py-0.5 rounded mb-2 text-white" style={{ backgroundColor: fill.default }}>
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
          Green dot = safe to call &nbsp;·&nbsp; Red dot = outside calling hours &nbsp;·&nbsp; Hover for details
        </p>
      </div>
    </div>
  );
}
