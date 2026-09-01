export const DAILY_CALL_MIN = 100;
export const DAILY_TALK_MIN = 9000;

export function todayKey(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", hour12: false,
  }).formatToParts(now);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  let date = `${p["year"]}-${p["month"]}-${p["day"]}`;
  if (parseInt(p["hour"] ?? "10") < 10) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() - 1);
    date = d.toLocaleDateString("en-CA");
  }
  return date;
}

export function monthKey(): string { return todayKey().slice(0, 7); }

export function final5DayCount(enrollments: { enrolledAt: Date | string }[]): number {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const cutoff = new Date(now.getFullYear(), now.getMonth(), lastDay - 4);
  cutoff.setHours(0, 0, 0, 0);
  return enrollments.filter((e) => new Date(e.enrolledAt) >= cutoff).length;
}

export function calcRmsBonus(
  dealCount: number,
  totalDebtCents: number,
  final5Count: number,
  todayCallCount: number,
  todayTalkSeconds: number,
) {
  const totalDebt = totalDebtCents / 100;
  const enrolledDollarBonus = Math.floor(totalDebt / 25000) * 50;
  const perDealBonus = dealCount * 35;
  let dealCountBonus = 0;
  if (dealCount >= 9)      dealCountBonus = 500;
  else if (dealCount >= 7) dealCountBonus = 350;
  else if (dealCount >= 5) dealCountBonus = 200;
  else if (dealCount >= 3) dealCountBonus = 100;
  let pushBonus = 0;
  if (final5Count >= 3)      pushBonus = 200;
  else if (final5Count >= 2) pushBonus = 100;
  const total = enrolledDollarBonus + perDealBonus + dealCountBonus + pushBonus;
  const monthlyMet       = totalDebt >= 25000 && dealCount >= 2;
  const todayActivityMet = todayCallCount >= DAILY_CALL_MIN && todayTalkSeconds >= DAILY_TALK_MIN;
  const eligible         = monthlyMet && todayActivityMet;
  return { enrolledDollarBonus, perDealBonus, dealCountBonus, pushBonus, total, eligible, monthlyMet, todayActivityMet };
}

export function calcKuberBonus(
  dealCount: number,
  leadsAssigned: number,
  final5Count: number,
  todayCallCount: number,
  todayTalkSeconds: number,
) {
  // Use the greater of leadsAssigned or dealCount as denominator so that:
  // 1. Agents with 0 leads assigned but real deals still earn conversion/accelerator bonuses
  //    (treats their deals as 100% conversion rather than 0%)
  // 2. Stale leadsAssigned data (fewer leads than deals) never inflates the rate above 100%
  const effectiveLeads = Math.max(leadsAssigned, dealCount);
  const conversionRate = effectiveLeads > 0 ? (dealCount / effectiveLeads) * 100 : 0;
  let perEnrollmentRate = 0;
  if (conversionRate >= 16)      perEnrollmentRate = 70;
  else if (conversionRate >= 14) perEnrollmentRate = 55;
  else if (conversionRate >= 12) perEnrollmentRate = 40;
  else if (conversionRate >= 10) perEnrollmentRate = 25;
  const conversionBonus = perEnrollmentRate * dealCount;
  let volumeBonus = 0;
  if (dealCount >= 15)      volumeBonus = 600;
  else if (dealCount >= 13) volumeBonus = 450;
  else if (dealCount >= 11) volumeBonus = 300;
  else if (dealCount >= 9)  volumeBonus = 200;
  else if (dealCount >= 7)  volumeBonus = 150;
  else if (dealCount >= 5)  volumeBonus = 100;
  let acceleratorBonus = 0;
  if (conversionRate >= 16)      acceleratorBonus = 500;
  else if (conversionRate >= 15) acceleratorBonus = 300;
  else if (conversionRate >= 14) acceleratorBonus = 200;
  else if (conversionRate >= 13) acceleratorBonus = 100;
  let pushBonus = 0;
  if (final5Count >= 5)      pushBonus = 200;
  else if (final5Count >= 3) pushBonus = 100;
  const total = conversionBonus + volumeBonus + acceleratorBonus + pushBonus;
  const monthlyMet       = dealCount > 0;
  const todayActivityMet = todayCallCount >= DAILY_CALL_MIN && todayTalkSeconds >= DAILY_TALK_MIN;
  const eligible         = monthlyMet && todayActivityMet;
  return {
    conversionRate: Math.round(conversionRate * 10) / 10,
    perEnrollmentRate, conversionBonus, volumeBonus, acceleratorBonus, pushBonus,
    total, eligible, monthlyMet, todayActivityMet,
  };
}

export interface KuberNewChampionMetric {
  userId: string;
  dealCount: number;
  debtCents: number;
}

export interface KuberNewChampionAwards {
  dealsChampionBonus: number;
  debtChampionBonus: number;
}

export function calcKuberNewChampionAwards(metrics: KuberNewChampionMetric[]): Map<string, KuberNewChampionAwards> {
  const awards = new Map<string, KuberNewChampionAwards>();
  const active = metrics.filter((metric) => metric.dealCount > 0);
  const topDeals = active.length > 0 ? Math.max(...active.map((metric) => metric.dealCount)) : 0;
  const topDebt = active.length > 0 ? Math.max(...active.map((metric) => metric.debtCents)) : 0;

  for (const metric of active) {
    awards.set(metric.userId, {
      dealsChampionBonus: metric.dealCount === topDeals ? 250 : 0,
      debtChampionBonus: metric.debtCents === topDebt ? 250 : 0,
    });
  }
  return awards;
}

export function calcKuberNewBonus(
  dealCount: number,
  totalDebtCents: number,
  championAwards: KuberNewChampionAwards = { dealsChampionBonus: 0, debtChampionBonus: 0 },
) {
  const totalDebt = totalDebtCents / 100;
  const enrollmentBonus = dealCount * 25;

  let productionBonus = 0;
  if (totalDebt >= 175_000) {
    productionBonus = 200 + Math.floor((totalDebt - 175_000) / 25_000) * 50;
  } else if (totalDebt >= 150_000) {
    productionBonus = 150;
  } else if (totalDebt >= 125_000) {
    productionBonus = 100;
  } else if (totalDebt >= 100_000) {
    productionBonus = 75;
  } else if (totalDebt >= 75_000) {
    productionBonus = 50;
  } else if (totalDebt >= 50_000) {
    productionBonus = 25;
  }

  const monthlyMet = dealCount > 0;
  const championBonus = championAwards.dealsChampionBonus + championAwards.debtChampionBonus;
  return {
    enrollmentBonus,
    productionBonus,
    dealsChampionBonus: championAwards.dealsChampionBonus,
    debtChampionBonus: championAwards.debtChampionBonus,
    championBonus,
    total: enrollmentBonus + productionBonus + championBonus,
    eligible: monthlyMet,
    monthlyMet,
    todayActivityMet: true,
    qualifiedFundedEnrollments: dealCount,
    enrolledDebtCents: totalDebtCents,
  };
}
