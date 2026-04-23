import { useState, useEffect, useMemo } from "react";
import { Clock, MapPin, CheckCircle2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

type TimeZoneData = {
  id: string;
  name: string;
  iana: string;
  abbrev: string;
};

const TIME_ZONES: TimeZoneData[] = [
  { id: "et", name: "Eastern Time", iana: "America/New_York", abbrev: "ET" },
  { id: "ct", name: "Central Time", iana: "America/Chicago", abbrev: "CT" },
  { id: "mt", name: "Mountain Time", iana: "America/Denver", abbrev: "MT" },
  { id: "pt", name: "Pacific Time", iana: "America/Los_Angeles", abbrev: "PT" },
  { id: "akt", name: "Alaska Time", iana: "America/Anchorage", abbrev: "AKT" },
  { id: "ht", name: "Hawaii Time", iana: "Pacific/Honolulu", abbrev: "HT" },
];

export default function Home() {
  const [now, setNow] = useState(new Date());
  const [use24Hour, setUse24Hour] = useState(false);
  const [localIana, setLocalIana] = useState("");

  useEffect(() => {
    setLocalIana(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimeInfo = (date: Date, iana: string, use24h: boolean) => {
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

    const dateFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: iana,
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    const dateStr = dateFormatter.format(date);

    // Calculate UTC offset
    const timeString = new Intl.DateTimeFormat("en-US", {
      timeZone: iana,
      timeZoneName: "shortOffset",
    }).format(date);
    
    // Attempt to extract GMT/UTC offset string from something like "1/1/2023, GMT-5"
    let offsetStr = "";
    const offsetMatch = timeString.match(/(GMT|UTC)([+-]\d+(:\d+)?)/);
    if (offsetMatch) {
      offsetStr = `UTC${offsetMatch[2]}`;
    } else {
      // Fallback
      offsetStr = "UTC";
    }

    // Basic DST check by comparing with January offset
    const jan = new Date(date.getFullYear(), 0, 1);
    const jul = new Date(date.getFullYear(), 6, 1);
    const getOffsetNum = (d: Date) => {
        const str = new Intl.DateTimeFormat('en-US', { timeZone: iana, timeZoneName: 'shortOffset' }).format(d);
        const match = str.match(/[+-]\d+/);
        return match ? parseInt(match[0]) : 0;
    };
    const janOffset = getOffsetNum(jan);
    const julOffset = getOffsetNum(jul);
    const currentOffset = getOffsetNum(date);
    
    // In Northern Hemisphere, DST means offset is strictly greater than standard time offset
    // This is a naive heuristic but works for US time zones
    let isDst = false;
    if (janOffset !== julOffset) {
        isDst = currentOffset > Math.min(janOffset, julOffset);
    }

    return { hour, minute, second, dayPeriod, dateStr, offsetStr, isDst };
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col px-6 py-12 md:p-12 font-sans selection:bg-primary/30">
      <header className="max-w-7xl mx-auto w-full mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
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
          <Label htmlFor="format-toggle" className="text-sm font-medium cursor-pointer" data-testid="toggle-format">
            12H
          </Label>
          <Switch
            id="format-toggle"
            checked={use24Hour}
            onCheckedChange={setUse24Hour}
            className="data-[state=checked]:bg-primary"
          />
          <Label htmlFor="format-toggle" className="text-sm font-medium cursor-pointer">
            24H
          </Label>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {TIME_ZONES.map((tz) => {
          const { hour, minute, second, dayPeriod, dateStr, offsetStr, isDst } = formatTimeInfo(
            now,
            tz.iana,
            use24Hour
          );
          
          const isLocal = tz.iana === localIana;

          return (
            <div
              key={tz.id}
              data-testid={`timezone-card-${tz.name}`}
              className={`relative overflow-hidden rounded-2xl p-6 transition-all duration-300 border ${
                isLocal 
                  ? "bg-primary/5 border-primary/50 shadow-[0_0_30px_-10px_rgba(var(--primary),0.3)]" 
                  : "bg-card border-border hover:border-primary/30 shadow-lg shadow-black/20"
              }`}
            >
              {isLocal && (
                <div 
                  className="absolute top-0 right-0 bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-bl-xl tracking-wide flex items-center gap-1.5"
                  data-testid="local-time-indicator"
                >
                  <MapPin className="w-3 h-3" />
                  YOUR LOCAL TIME
                </div>
              )}

              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">
                    {tz.name}
                  </h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-semibold px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">
                      {tz.abbrev}
                    </span>
                    <span className="text-sm text-muted-foreground">{offsetStr}</span>
                  </div>
                </div>
                
                {isDst && (
                  <span className="text-xs font-bold text-amber-400 bg-amber-400/10 px-2 py-1 rounded">
                    DST ACTIVE
                  </span>
                )}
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
                    <span className="text-base md:text-lg font-sans font-bold text-primary mt-1 tracking-wider uppercase">
                      {dayPeriod}
                    </span>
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
    </div>
  );
}
