import { useState, useEffect, useCallback } from "react";
import { Clock, MapPin, Phone, PhoneOff, ArrowLeftRight, RefreshCw, Search, X } from "lucide-react";
import USMap from "@/components/USMap";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

type TzKey = "ET" | "CT" | "MT" | "PT" | "AKT" | "HT" | "AZT";

type TimeZoneData = {
  id: string;
  name: string;
  iana: string;
  abbrev: TzKey;
};

const TIME_ZONES: TimeZoneData[] = [
  { id: "et",  name: "Eastern Time",  iana: "America/New_York",    abbrev: "ET"  },
  { id: "ct",  name: "Central Time",  iana: "America/Chicago",     abbrev: "CT"  },
  { id: "mt",  name: "Mountain Time", iana: "America/Denver",      abbrev: "MT"  },
  { id: "pt",  name: "Pacific Time",  iana: "America/Los_Angeles", abbrev: "PT"  },
  { id: "akt", name: "Alaska Time",   iana: "America/Anchorage",   abbrev: "AKT" },
  { id: "ht",  name: "Hawaii Time",   iana: "Pacific/Honolulu",    abbrev: "HT"  },
];

const TZ_IANA: Record<TzKey, string> = {
  ET:  "America/New_York",
  CT:  "America/Chicago",
  MT:  "America/Denver",
  PT:  "America/Los_Angeles",
  AKT: "America/Anchorage",
  HT:  "Pacific/Honolulu",
  AZT: "America/Phoenix",
};

const TZ_COLORS: Record<TzKey, { bg: string; border: string; text: string; label: string }> = {
  ET:  { bg: "bg-rose-700/80",    border: "border-rose-500",    text: "text-rose-100",    label: "Eastern"  },
  CT:  { bg: "bg-amber-600/80",   border: "border-amber-400",   text: "text-amber-100",   label: "Central"  },
  MT:  { bg: "bg-emerald-700/80", border: "border-emerald-400", text: "text-emerald-100", label: "Mountain" },
  PT:  { bg: "bg-orange-600/80",  border: "border-orange-400",  text: "text-orange-100",  label: "Pacific"  },
  AKT: { bg: "bg-sky-700/80",     border: "border-sky-400",     text: "text-sky-100",     label: "Alaska"   },
  HT:  { bg: "bg-purple-700/80",  border: "border-purple-400",  text: "text-purple-100",  label: "Hawaii"   },
  AZT: { bg: "bg-teal-700/80",    border: "border-teal-400",    text: "text-teal-100",    label: "AZ (no DST)" },
};

type StateEntry = {
  abbr: string;
  name: string;
  tz: TzKey;
  col: number;
  row: number;
};

// Geographic tile-grid positions (col, row) — approximates US cartogram layout
const STATES: StateEntry[] = [
  { abbr: "ME", name: "Maine",          tz: "ET",  col: 10, row: 0 },
  { abbr: "VT", name: "Vermont",        tz: "ET",  col: 9,  row: 1 },
  { abbr: "NH", name: "New Hampshire",  tz: "ET",  col: 10, row: 1 },
  { abbr: "WA", name: "Washington",     tz: "PT",  col: 1,  row: 2 },
  { abbr: "MT", name: "Montana",        tz: "MT",  col: 2,  row: 2 },
  { abbr: "ND", name: "North Dakota",   tz: "CT",  col: 3,  row: 2 },
  { abbr: "MN", name: "Minnesota",      tz: "CT",  col: 4,  row: 2 },
  { abbr: "NY", name: "New York",       tz: "ET",  col: 8,  row: 2 },
  { abbr: "MA", name: "Massachusetts",  tz: "ET",  col: 9,  row: 2 },
  { abbr: "RI", name: "Rhode Island",   tz: "ET",  col: 10, row: 2 },
  { abbr: "OR", name: "Oregon",         tz: "PT",  col: 1,  row: 3 },
  { abbr: "ID", name: "Idaho",          tz: "MT",  col: 2,  row: 3 },
  { abbr: "SD", name: "South Dakota",   tz: "CT",  col: 3,  row: 3 },
  { abbr: "WI", name: "Wisconsin",      tz: "CT",  col: 4,  row: 3 },
  { abbr: "MI", name: "Michigan",       tz: "ET",  col: 5,  row: 3 },
  { abbr: "PA", name: "Pennsylvania",   tz: "ET",  col: 7,  row: 3 },
  { abbr: "NJ", name: "New Jersey",     tz: "ET",  col: 8,  row: 3 },
  { abbr: "CT", name: "Connecticut",    tz: "ET",  col: 9,  row: 3 },
  { abbr: "CA", name: "California",     tz: "PT",  col: 1,  row: 4 },
  { abbr: "NV", name: "Nevada",         tz: "PT",  col: 2,  row: 4 },
  { abbr: "WY", name: "Wyoming",        tz: "MT",  col: 3,  row: 4 },
  { abbr: "IA", name: "Iowa",           tz: "CT",  col: 4,  row: 4 },
  { abbr: "IL", name: "Illinois",       tz: "CT",  col: 5,  row: 4 },
  { abbr: "IN", name: "Indiana",        tz: "ET",  col: 6,  row: 4 },
  { abbr: "OH", name: "Ohio",           tz: "ET",  col: 7,  row: 4 },
  { abbr: "WV", name: "West Virginia",  tz: "ET",  col: 8,  row: 4 },
  { abbr: "DE", name: "Delaware",       tz: "ET",  col: 9,  row: 4 },
  { abbr: "MD", name: "Maryland",       tz: "ET",  col: 10, row: 4 },
  { abbr: "AZ", name: "Arizona",        tz: "AZT", col: 2,  row: 5 },
  { abbr: "CO", name: "Colorado",       tz: "MT",  col: 3,  row: 5 },
  { abbr: "NE", name: "Nebraska",       tz: "CT",  col: 4,  row: 5 },
  { abbr: "MO", name: "Missouri",       tz: "CT",  col: 5,  row: 5 },
  { abbr: "KY", name: "Kentucky",       tz: "ET",  col: 6,  row: 5 },
  { abbr: "VA", name: "Virginia",       tz: "ET",  col: 7,  row: 5 },
  { abbr: "NC", name: "North Carolina", tz: "ET",  col: 8,  row: 5 },
  { abbr: "DC", name: "Washington DC",  tz: "ET",  col: 9,  row: 5 },
  { abbr: "HI", name: "Hawaii",         tz: "HT",  col: 1,  row: 6 },
  { abbr: "NM", name: "New Mexico",     tz: "MT",  col: 2,  row: 6 },
  { abbr: "UT", name: "Utah",           tz: "MT",  col: 3,  row: 6 },
  { abbr: "KS", name: "Kansas",         tz: "CT",  col: 4,  row: 6 },
  { abbr: "TN", name: "Tennessee",      tz: "CT",  col: 5,  row: 6 },
  { abbr: "NC2", name: "", tz: "ET", col: 8, row: 5 }, // skip duplicate
  { abbr: "SC", name: "South Carolina", tz: "ET",  col: 8,  row: 6 },
  { abbr: "GA", name: "Georgia",        tz: "ET",  col: 9,  row: 6 },
  { abbr: "AK", name: "Alaska",         tz: "AKT", col: 0,  row: 7 },
  { abbr: "TX", name: "Texas",          tz: "CT",  col: 3,  row: 7 },
  { abbr: "OK", name: "Oklahoma",       tz: "CT",  col: 4,  row: 7 },
  { abbr: "AR", name: "Arkansas",       tz: "CT",  col: 5,  row: 7 },
  { abbr: "MS", name: "Mississippi",    tz: "CT",  col: 6,  row: 7 },
  { abbr: "AL", name: "Alabama",        tz: "CT",  col: 7,  row: 7 },
  { abbr: "LA", name: "Louisiana",      tz: "CT",  col: 5,  row: 8 },
  { abbr: "FL", name: "Florida",        tz: "ET",  col: 8,  row: 8 },
];

// Remove the duplicate placeholder
const MAP_STATES = STATES.filter(s => s.abbr !== "NC2");

type ConvTzKey = "EGY" | "ET" | "CT" | "MT" | "PT" | "AKT" | "HT";

const CONVERTER_ZONES: { key: ConvTzKey; name: string; iana: string; flag: string }[] = [
  { key: "EGY", name: "Egypt Time",    iana: "Africa/Cairo",        flag: "EG" },
  { key: "ET",  name: "Eastern Time",  iana: "America/New_York",    flag: "US" },
  { key: "CT",  name: "Central Time",  iana: "America/Chicago",     flag: "US" },
  { key: "MT",  name: "Mountain Time", iana: "America/Denver",      flag: "US" },
  { key: "PT",  name: "Pacific Time",  iana: "America/Los_Angeles", flag: "US" },
  { key: "AKT", name: "Alaska Time",   iana: "America/Anchorage",   flag: "US" },
  { key: "HT",  name: "Hawaii Time",   iana: "Pacific/Honolulu",    flag: "US" },
];

const CONV_COLORS: Record<ConvTzKey, string> = {
  EGY: "border-yellow-500/40 bg-yellow-500/10",
  ET:  "border-rose-500/40 bg-rose-500/10",
  CT:  "border-amber-500/40 bg-amber-500/10",
  MT:  "border-emerald-500/40 bg-emerald-500/10",
  PT:  "border-orange-500/40 bg-orange-500/10",
  AKT: "border-sky-500/40 bg-sky-500/10",
  HT:  "border-purple-500/40 bg-purple-500/10",
};

function buildDateInZone(hour: number, minute: number, iana: string): Date {
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const year  = parseInt(dateParts.find(p => p.type === "year")!.value);
  const month = parseInt(dateParts.find(p => p.type === "month")!.value) - 1;
  const day   = parseInt(dateParts.find(p => p.type === "day")!.value);

  const candidate = new Date(Date.UTC(year, month, day, hour, minute, 0));

  const offsetStr = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    timeZoneName: "shortOffset",
  }).format(candidate);
  const offsetMatch = offsetStr.match(/GMT([+-]\d+(?::\d+)?)/);
  let offsetMinutes = 0;
  if (offsetMatch) {
    const [hStr, mStr] = offsetMatch[1].split(":");
    const h = parseInt(hStr);
    const m = mStr ? parseInt(mStr) : 0;
    offsetMinutes = h * 60 + (h >= 0 ? m : -m);
  }

  return new Date(Date.UTC(year, month, day, hour, minute, 0) - offsetMinutes * 60000);
}

function getOffsetLabel(date: Date, iana: string): string {
  const s = new Intl.DateTimeFormat("en-US", { timeZone: iana, timeZoneName: "shortOffset" }).format(date);
  const m = s.match(/(GMT|UTC)([+-]\d+(:\d+)?)/);
  return m ? `UTC${m[2]}` : "UTC";
}

// Full 50-state + DC table data (sorted alphabetically)
const ALL_STATES: { name: string; tz: TzKey }[] = [
  { name: "Alabama",          tz: "CT"  },
  { name: "Alaska",           tz: "AKT" },
  { name: "Arizona",          tz: "AZT" },
  { name: "Arkansas",         tz: "CT"  },
  { name: "California",       tz: "PT"  },
  { name: "Colorado",         tz: "MT"  },
  { name: "Connecticut",      tz: "ET"  },
  { name: "Delaware",         tz: "ET"  },
  { name: "Florida",          tz: "ET"  },
  { name: "Georgia",          tz: "ET"  },
  { name: "Hawaii",           tz: "HT"  },
  { name: "Idaho",            tz: "MT"  },
  { name: "Illinois",         tz: "CT"  },
  { name: "Indiana",          tz: "ET"  },
  { name: "Iowa",             tz: "CT"  },
  { name: "Kansas",           tz: "CT"  },
  { name: "Kentucky",         tz: "ET"  },
  { name: "Louisiana",        tz: "CT"  },
  { name: "Maine",            tz: "ET"  },
  { name: "Maryland",         tz: "ET"  },
  { name: "Massachusetts",    tz: "ET"  },
  { name: "Michigan",         tz: "ET"  },
  { name: "Minnesota",        tz: "CT"  },
  { name: "Mississippi",      tz: "CT"  },
  { name: "Missouri",         tz: "CT"  },
  { name: "Montana",          tz: "MT"  },
  { name: "Nebraska",         tz: "CT"  },
  { name: "Nevada",           tz: "PT"  },
  { name: "New Hampshire",    tz: "ET"  },
  { name: "New Jersey",       tz: "ET"  },
  { name: "New Mexico",       tz: "MT"  },
  { name: "New York",         tz: "ET"  },
  { name: "North Carolina",   tz: "ET"  },
  { name: "North Dakota",     tz: "CT"  },
  { name: "Ohio",             tz: "ET"  },
  { name: "Oklahoma",         tz: "CT"  },
  { name: "Oregon",           tz: "PT"  },
  { name: "Pennsylvania",     tz: "ET"  },
  { name: "Rhode Island",     tz: "ET"  },
  { name: "South Carolina",   tz: "ET"  },
  { name: "South Dakota",     tz: "CT"  },
  { name: "Tennessee",        tz: "CT"  },
  { name: "Texas",            tz: "CT"  },
  { name: "Utah",             tz: "MT"  },
  { name: "Vermont",          tz: "ET"  },
  { name: "Virginia",         tz: "ET"  },
  { name: "Washington",       tz: "PT"  },
  { name: "Washington DC",    tz: "ET"  },
  { name: "West Virginia",    tz: "ET"  },
  { name: "Wisconsin",        tz: "CT"  },
  { name: "Wyoming",          tz: "MT"  },
];

function getHourIn(date: Date, iana: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    hour: "numeric",
    hour12: false,
  }).formatToParts(date);
  const h = parts.find((p) => p.type === "hour")?.value;
  return h ? parseInt(h, 10) % 24 : 0;
}

function isSafeToCall(date: Date, iana: string): boolean {
  const hour = getHourIn(date, iana);
  return hour >= 8 && hour < 21;
}

function formatTimeIn(date: Date, iana: string, use24h: boolean): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  }).format(date);
}

function formatFullTimeIn(date: Date, iana: string, use24h: boolean): {
  hour: string; minute: string; second: string; dayPeriod: string;
  dateStr: string; offsetStr: string; isDst: boolean;
} {
  const timeFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: !use24h,
  });
  const parts = timeFormatter.formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value || "";
  const minute = parts.find((p) => p.type === "minute")?.value || "";
  const second = parts.find((p) => p.type === "second")?.value || "";
  const dayPeriod = parts.find((p) => p.type === "dayPeriod")?.value || "";

  const dateStr = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);

  const timeString = new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    timeZoneName: "shortOffset",
  }).format(date);
  const offsetMatch = timeString.match(/(GMT|UTC)([+-]\d+(:\d+)?)/);
  const offsetStr = offsetMatch ? `UTC${offsetMatch[2]}` : "UTC";

  const jan = new Date(date.getFullYear(), 0, 1);
  const jul = new Date(date.getFullYear(), 6, 1);
  const getOffsetNum = (d: Date) => {
    const s = new Intl.DateTimeFormat("en-US", { timeZone: iana, timeZoneName: "shortOffset" }).format(d);
    const m = s.match(/[+-]\d+/);
    return m ? parseInt(m[0]) : 0;
  };
  const janOff = getOffsetNum(jan);
  const julOff = getOffsetNum(jul);
  const curOff = getOffsetNum(date);
  const isDst = janOff !== julOff && curOff > Math.min(janOff, julOff);

  return { hour, minute, second, dayPeriod, dateStr, offsetStr, isDst };
}

export default function Home() {
  const [now, setNow] = useState(new Date());
  const [use24Hour, setUse24Hour] = useState(false);
  const [localIana, setLocalIana] = useState("");

  // Converter state
  const [convSource, setConvSource] = useState<ConvTzKey>("EGY");
  const [convHour, setConvHour] = useState(12);
  const [convMinute, setConvMinute] = useState(0);
  const [stateSearch, setStateSearch] = useState("");

  const TZ_KEY_TO_CONV: Record<TzKey, ConvTzKey> = {
    ET: "ET", CT: "CT", MT: "MT", PT: "PT", AKT: "AKT", HT: "HT", AZT: "MT",
  };

  const matchedState = stateSearch.trim()
    ? ALL_STATES.find((s) => {
        const q = stateSearch.trim().toLowerCase();
        const abbr = (STATES.find((ms) => ms.name === s.name)?.abbr ?? "").toLowerCase();
        return s.name.toLowerCase().includes(q) || abbr === q;
      }) ?? null
    : null;

  const syncConverterToNow = useCallback((sourceKey: ConvTzKey) => {
    const sourceIana = CONVERTER_ZONES.find(z => z.key === sourceKey)!.iana;
    const p = new Intl.DateTimeFormat("en-US", {
      timeZone: sourceIana,
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    }).formatToParts(new Date());
    const h = parseInt(p.find(x => x.type === "hour")!.value) % 24;
    const m = parseInt(p.find(x => x.type === "minute")!.value);
    setConvHour(h);
    setConvMinute(m);
  }, []);

  useEffect(() => {
    setLocalIana(Intl.DateTimeFormat().resolvedOptions().timeZone);
    syncConverterToNow("EGY");
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [syncConverterToNow]);

  // Sync converter to matched state's timezone
  useEffect(() => {
    if (!matchedState) return;
    const convKey = TZ_KEY_TO_CONV[matchedState.tz];
    setConvSource(convKey);
    syncConverterToNow(convKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchedState?.name]);

  // Build grid dimensions
  const maxCol = Math.max(...MAP_STATES.map((s) => s.col));
  const maxRow = Math.max(...MAP_STATES.map((s) => s.row));

  // Index map states by grid position
  const gridIndex: Record<string, StateEntry> = {};
  for (const s of MAP_STATES) {
    gridIndex[`${s.col}-${s.row}`] = s;
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col px-4 py-8 md:px-8 md:py-12 font-sans">
      {/* Header */}
      <header className="max-w-7xl mx-auto w-full mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2 text-primary">
            <Clock className="w-8 h-8" />
            <h1 className="text-3xl font-bold tracking-tight">US Time Zones</h1>
          </div>
          <p className="text-muted-foreground text-lg max-w-xl">
            Live synchronization across all major regions in the United States.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-card px-4 py-3 rounded-xl border border-border shadow-sm">
          <Label htmlFor="format-toggle" className="text-sm font-medium cursor-pointer" data-testid="toggle-format">12H</Label>
          <Switch id="format-toggle" checked={use24Hour} onCheckedChange={setUse24Hour} className="data-[state=checked]:bg-primary" />
          <Label htmlFor="format-toggle" className="text-sm font-medium cursor-pointer">24H</Label>
        </div>
      </header>

      {/* Global Search Bar */}
      <div className="max-w-7xl mx-auto w-full mb-8">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search any state to focus it everywhere…"
            value={stateSearch}
            onChange={(e) => setStateSearch(e.target.value)}
            className="w-full bg-card border border-border rounded-2xl pl-12 pr-12 py-3.5 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary transition shadow-sm"
          />
          {stateSearch && (
            <button
              onClick={() => setStateSearch("")}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        {matchedState && (
          <p className="text-xs text-primary mt-2 pl-1 font-medium">
            Showing: <span className="font-bold">{matchedState.name}</span> — {TZ_COLORS[matchedState.tz].label} Time
          </p>
        )}
      </div>

      {/* Timezone Cards */}
      <main className="max-w-7xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-12">
        {(matchedState
          ? TIME_ZONES.filter((tz) => tz.abbrev === matchedState.tz || (matchedState.tz === "AZT" && tz.abbrev === "MT"))
          : TIME_ZONES
        ).map((tz) => {
          const { hour, minute, second, dayPeriod, dateStr, offsetStr, isDst } = formatFullTimeIn(now, tz.iana, use24Hour);
          const isLocal = tz.iana === localIana;
          const safe = isSafeToCall(now, tz.iana);
          return (
            <div
              key={tz.id}
              data-testid={`timezone-card-${tz.name}`}
              className={`relative overflow-hidden rounded-2xl p-6 transition-all duration-300 border ${
                isLocal
                  ? "bg-primary/5 border-primary/50 shadow-[0_0_30px_-10px_rgba(59,130,246,0.4)]"
                  : "bg-card border-border hover:border-primary/30 shadow-lg shadow-black/20"
              }`}
            >
              {isLocal && (
                <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-bl-xl tracking-wide flex items-center gap-1.5" data-testid="local-time-indicator">
                  <MapPin className="w-3 h-3" />
                  YOUR LOCAL TIME
                </div>
              )}
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">{tz.name}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-semibold px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">{tz.abbrev}</span>
                    <span className="text-sm text-muted-foreground">{offsetStr}</span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {isDst && <span className="text-xs font-bold text-amber-400 bg-amber-400/10 px-2 py-1 rounded">DST ACTIVE</span>}
                  <span className={`text-xs font-bold px-2 py-1 rounded flex items-center gap-1 ${safe ? "text-green-400 bg-green-400/10" : "text-red-400 bg-red-400/10"}`}>
                    {safe ? <Phone className="w-3 h-3" /> : <PhoneOff className="w-3 h-3" />}
                    {safe ? "SAFE TO CALL" : "DO NOT CALL"}
                  </span>
                </div>
              </div>
              <div
                className="mb-4 flex items-baseline font-mono text-5xl md:text-6xl lg:text-7xl font-bold tracking-tighter"
                data-testid={`time-display-${tz.name}`}
              >
                <span>{hour}</span>
                <span className="opacity-60 mx-1 animate-pulse">:</span>
                <span>{minute}</span>
                <div className="flex flex-col ml-3">
                  <span className="text-2xl md:text-3xl text-muted-foreground leading-none">{second}</span>
                  {!use24Hour && (
                    <span className="text-base md:text-lg font-sans font-bold text-primary mt-1 tracking-wider uppercase">{dayPeriod}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground font-medium pt-4 border-t border-border/50">
                <div className="w-2 h-2 rounded-full bg-primary/60"></div>
                {dateStr}
              </div>
            </div>
          );
        })}
      </main>

      {/* Time Converter */}
      <section className="max-w-7xl mx-auto w-full mb-12" data-testid="converter-section">
        <div className="flex items-center gap-3 mb-5">
          <ArrowLeftRight className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-bold tracking-tight">Egypt ↔ US Time Converter</h2>
          <span className="text-xs text-muted-foreground">Enter any time in any zone to see all conversions</span>
        </div>

        <div className="bg-card rounded-2xl border border-border p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-5 items-start md:items-end">
            {/* Source selector */}
            <div className="flex flex-col gap-2 min-w-[200px]">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Convert From</label>
              <select
                data-testid="converter-source-select"
                value={convSource}
                onChange={(e) => {
                  const k = e.target.value as ConvTzKey;
                  setConvSource(k);
                  syncConverterToNow(k);
                }}
                className="bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer"
              >
                {CONVERTER_ZONES.map(z => (
                  <option key={z.key} value={z.key}>{z.name}</option>
                ))}
              </select>
            </div>

            {/* Hour input */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Hour (0–23)</label>
              <select
                data-testid="converter-hour-select"
                value={convHour}
                onChange={(e) => setConvHour(parseInt(e.target.value))}
                className="bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer w-24"
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>{String(i).padStart(2, "0")}</option>
                ))}
              </select>
            </div>

            {/* Minute input */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Minute</label>
              <select
                data-testid="converter-minute-select"
                value={convMinute}
                onChange={(e) => setConvMinute(parseInt(e.target.value))}
                className="bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer w-24"
              >
                {Array.from({ length: 60 }, (_, i) => (
                  <option key={i} value={i}>{String(i).padStart(2, "0")}</option>
                ))}
              </select>
            </div>

            {/* Use current time button */}
            <button
              data-testid="converter-use-now"
              onClick={() => syncConverterToNow(convSource)}
              className="flex items-center gap-2 bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Use Current Time
            </button>
          </div>

          {/* Input display */}
          <div className="mt-5 p-4 rounded-xl border border-primary/20 bg-primary/5">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-sm text-muted-foreground">Converting</span>
              <span className="font-mono text-2xl font-bold text-primary">
                {String(convHour).padStart(2, "0")}:{String(convMinute).padStart(2, "0")}
              </span>
              <span className="text-sm font-semibold text-foreground">
                {CONVERTER_ZONES.find(z => z.key === convSource)!.name}
              </span>
              <span className="text-sm text-muted-foreground">
                ({getOffsetLabel(buildDateInZone(convHour, convMinute, CONVERTER_ZONES.find(z => z.key === convSource)!.iana), CONVERTER_ZONES.find(z => z.key === convSource)!.iana)})
              </span>
              <ArrowLeftRight className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">all other zones</span>
            </div>
          </div>
        </div>

        {/* Conversion result cards */}
        {(() => {
          const sourceZone = CONVERTER_ZONES.find(z => z.key === convSource)!;
          const convertedDate = buildDateInZone(convHour, convMinute, sourceZone.iana);
          const targets = CONVERTER_ZONES.filter(z => z.key !== convSource);

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {targets.map((tz) => {
                const timeStr = new Intl.DateTimeFormat("en-US", {
                  timeZone: tz.iana,
                  hour: "numeric",
                  minute: "2-digit",
                  hour12: !use24Hour,
                }).format(convertedDate);

                const dateStr = new Intl.DateTimeFormat("en-US", {
                  timeZone: tz.iana,
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                }).format(convertedDate);

                const offset = getOffsetLabel(convertedDate, tz.iana);
                const hourInTz = parseInt(
                  new Intl.DateTimeFormat("en-US", {
                    timeZone: tz.iana, hour: "numeric", hour12: false,
                  }).format(convertedDate)
                ) % 24;
                const safe = hourInTz >= 8 && hourInTz < 20;
                const colorClass = CONV_COLORS[tz.key];

                return (
                  <div
                    key={tz.key}
                    data-testid={`converter-result-${tz.key.toLowerCase()}`}
                    className={`rounded-xl border p-4 transition-all ${colorClass}`}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-0.5">{tz.key === "EGY" ? "Egypt" : tz.key}</div>
                        <div className="text-sm font-semibold text-foreground">{tz.name}</div>
                        <div className="text-xs text-muted-foreground">{offset}</div>
                      </div>
                      <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full ${safe ? "bg-green-500/15 text-green-400 border border-green-500/30" : "bg-red-500/15 text-red-400 border border-red-500/30"}`}>
                        {safe ? <Phone className="w-3 h-3" /> : <PhoneOff className="w-3 h-3" />}
                        {safe ? "Safe" : "No Call"}
                      </span>
                    </div>
                    <div className="font-mono text-3xl font-bold text-foreground tracking-tight" data-testid={`conv-time-${tz.key.toLowerCase()}`}>
                      {timeStr}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">{dateStr}</div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </section>

      {/* US Map */}
      <section className="max-w-7xl mx-auto w-full mb-10" data-testid="us-map-section">
        <div className="flex items-center gap-3 mb-4">
          <MapPin className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-bold tracking-tight">US Time Zone Map</h2>
        </div>
        <USMap now={now} use24Hour={use24Hour} highlightState={matchedState?.name} />
      </section>

      {/* States Table */}
      <section className="max-w-7xl mx-auto w-full mb-12" data-testid="states-table-section">
        <div className="flex items-center gap-3 mb-4">
          <Phone className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-bold tracking-tight">All States — Calling Status</h2>
          <span className="text-xs text-muted-foreground ml-auto">Safe hours: 8:00 AM – 9:00 PM local time</span>
        </div>

        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="states-table">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground tracking-wide uppercase text-xs">State</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground tracking-wide uppercase text-xs">Current Time</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground tracking-wide uppercase text-xs">Time Zone</th>
                  <th className="text-left px-5 py-3 font-semibold text-muted-foreground tracking-wide uppercase text-xs">Safe to Call</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const filtered = ALL_STATES.filter((s) =>
                    s.name.toLowerCase().includes(stateSearch.toLowerCase().trim())
                  );
                  if (filtered.length === 0) {
                    return (
                      <tr>
                        <td colSpan={4} className="px-5 py-10 text-center text-muted-foreground text-sm">
                          No state found matching "<span className="text-foreground font-medium">{stateSearch}</span>"
                        </td>
                      </tr>
                    );
                  }
                  return filtered.map((s, i) => {
                    const iana = TZ_IANA[s.tz];
                    const timeStr = formatTimeIn(now, iana, use24Hour);
                    const safe = isSafeToCall(now, iana);
                    const col = TZ_COLORS[s.tz];
                    return (
                      <tr
                        key={s.name}
                        data-testid={`state-row-${s.name.replace(/\s+/g, "-").toLowerCase()}`}
                        className={`border-b border-border/50 transition-colors hover:bg-muted/20 ${i % 2 === 0 ? "" : "bg-muted/10"}`}
                      >
                        <td className="px-5 py-3 font-medium text-foreground">{s.name}</td>
                        <td className="px-5 py-3 font-mono font-semibold text-foreground" data-testid={`state-time-${s.name.replace(/\s+/g, "-").toLowerCase()}`}>
                          {timeStr}
                        </td>
                        <td className="px-5 py-3">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${col.bg} ${col.border} ${col.text}`}>
                            {col.label}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <span
                            data-testid={`state-call-status-${s.name.replace(/\s+/g, "-").toLowerCase()}`}
                            className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                              safe
                                ? "bg-green-500/10 text-green-400 border border-green-500/30"
                                : "bg-red-500/10 text-red-400 border border-red-500/30"
                            }`}
                          >
                            {safe ? <Phone className="w-3 h-3" /> : <PhoneOff className="w-3 h-3" />}
                            {safe ? "Safe to Call" : "Do Not Call"}
                          </span>
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
