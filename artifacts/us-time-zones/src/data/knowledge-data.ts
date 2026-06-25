export type ResultType = "pass" | "warn" | "fail";
export type AnswerVal = "yes" | "no" | "na" | null;

export interface VerifQ {
  id: string;
  q: string;
  guide?: string;
  yesResult: ResultType;
  noResult: ResultType;
  naLabel?: string;
  naResult?: ResultType;
  /** Only show this question when the referenced question has the given answer */
  showIf?: { qid: string; answer: "yes" | "no" | "na" };
}

export interface VerifStep {
  title: string;
  qs: VerifQ[];
}

export interface KnowledgeSection {
  title: string;
  color: string;
  items: string[];
  table?: { headers: string[]; rows: string[][] };
  note?: string;
}

export interface BackendKnowledge {
  id: string;
  name: string;
  shortName: string;
  accent: string; // tailwind text color
  badge: string;  // tailwind bg color
  fee: string;
  sections: KnowledgeSection[];
  steps: VerifStep[];
}

export const backends: BackendKnowledge[] = [
  {
    id: "level",
    name: "Level Debt",
    shortName: "Level",
    accent: "text-sky-300",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    fee: "25%",
    sections: [
      {
        title: "✅ Acceptable Debts",
        color: "border-emerald-500/30 bg-emerald-500/5",
        items: [
          "Unsecured debt — credit cards & loans",
          "Payday loans & tribal loans",
          "Repossessions — if client no longer has the vehicle",
          "Medical & back rent — less than 50% of overall debt",
          "Private student loans — NOT over 25% of total enrolled debt; client must no longer be in school; co-signer must also enroll; proof required. NOT accepted in CA. Discover private student loans not accepted.",
          "Business debt — business no longer operational OR client states on recorded line it is not profitable",
          "Discover debt/loans — NOT over 60% of total enrolled debt",
          "Accounts in active/pending litigation — case by case, must be reviewed by legal team",
          "Secured (if client agrees on recorded call to lose collateral): Republic Finance, Mariner Finance, Regional Finance, OneMain, Lendmark",
        ],
      },
      {
        title: "❌ Unacceptable Debts",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "Federal or Navient student loans",
          "SBA loans",
          "Timeshares",
          "IRS / Taxes",
          "Alimony / child support",
          "Casino debt",
          "Cash Call",
          "Overdraft accounts",
          "Debts from employers",
          "Private student loans — California residents",
        ],
      },
      {
        title: "📋 Debt Qualification Minimums",
        color: "border-amber-500/30 bg-amber-500/5",
        items: [
          "Creditor score 500 or greater — if lower, contact Affiliate Account Manager",
          "Budget must be positive by a minimum of $250",
          "$7,000 minimum total debt amount",
          "$200 minimum debt amount per account (Collections/Charge-Off accounts can be as low as $1)",
          "Debt must have made at least 1 payment before enrolling",
          "Debt can be current, in default, charged-off, or in collections",
          "Accounts CANNOT be currently in litigation unless approved by Negotiations Manager",
        ],
      },
      {
        title: "💳 Discover Special Rules",
        color: "border-violet-500/30 bg-violet-500/5",
        items: [
          "Discover CANNOT exceed 60% of total enrolled debt",
          "Formula: Discover balance × 70% ÷ 24 = minimum draft payment",
          "Example: $15,600 Discover → (15,600 × 0.70) / 24 = $455 minimum draft",
          "Exceptions reviewed by Nichole Miller / Christine Davis only",
          "Discover average settlement percentage is 70% — most litigious creditor",
        ],
      },
      {
        title: "📅 Program Length by Debt Amount",
        color: "border-sky-500/30 bg-sky-500/5",
        items: [],
        table: {
          headers: ["Total Enrolled Debt", "Program Length"],
          rows: [
            ["Below $10,000", "12–24 months"],
            ["$10,000 – $12,500", "12–30 months"],
            ["$12,500 – $15,000", "12–36 months"],
            ["$15,000 – $25,000", "12–42 months"],
            ["$25,000 – $35,000", "12–48 months"],
            ["$35,000 – $50,000", "12–54 months"],
            ["$50,000+", "12–60 months"],
          ],
        },
        note: "Deals with total debt $120k+ are rev shared. Co-applicants must be present for compliance call.",
      },
      {
        title: "🌴 California Enrollment Rules",
        color: "border-orange-500/30 bg-orange-500/5",
        items: [
          "All co-applicant debts must be joint — any non-joint debts need a separate agreement",
          "Co-applicant must be present on compliance calls",
          "Credit report or billing statement must be within 30 days of contract",
          "3-day rule: Client has 2 days after contract sent to consider; active on end of 3rd day",
          "CA clients CANNOT be charged an initial investment ($299 fee waived)",
          "Private student loans NOT accepted for CA residents",
        ],
      },
      {
        title: "⚖️ Legal Protection",
        color: "border-teal-500/30 bg-teal-500/5",
        items: [
          "Initial investment: $299 (checking, savings, or credit card — NOT for CA clients)",
          "Monthly benefit: $49/month for total debt below $20,000",
          "Monthly benefit: $59/month for total debt above $20,000",
          "Exceptions to lower/waive must be submitted to Slack with budget and valid reason — Level Debt manager must approve",
        ],
      },
      {
        title: "🚫 Unacceptable Creditors (No-Fly List)",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "⚠️ SECURED ONLY — Unsecured accounts ARE accepted: Lendmark | Mariner Finance | OneMain | Regional Finance | Republic Finance",
          "— FURNITURE / RENT-TO-OWN —",
          "Acceptance Now | ACIMA | Koalafi | RENT-A CENTER",
          "Bobs Discount Furniture | Bobs Finance | Bobs Furniture",
          "Farmers Furniture (FRMRS FURN) | Nebraska Furniture",
          "— HOME IMPROVEMENT / SOLAR / HVAC FINANCING —",
          "Aqua Finance | Enerbank | Service Finance Company (SVCFIN / SRVFINCO)",
          "GoodLeap | Loan Pal | SOLAR MOSAIC | PowerPay | FUTURE GREEN SERVICES",
          "West Creek Financial",
          "— CREDIT UNIONS (NOT ACCEPTED) —",
          "All State Employee Credit Union / STATEEMP | STATE EMPLOYEES C U",
          "EMPOWER FCU | EDUC EMP CU | ESL Credit Union | Garden Federal Credit Union",
          "Fort Worth Credit Union / Forth Worth CU | Fortera Credit Union",
          "Golden One Credit Union | Hawaii CU | REDSTONE Credit Union | WSECU",
          "Local Government Federal Credit Union",
          "— FINANCE COMPANIES —",
          "AGCO Finance | Bell Finance | BHG Financial / BHG Money (all BHGs)",
          "Concord Servicing | Cornerstone Financial | CreditCentral | Credologi LLC",
          "DR Bank | FCRP Capital LLC | Heights Financial | Island Finance (PR)",
          "ISPC | Kabbage Loans | LENDKEY TECHNOLOGIES | LHPCC Trust I",
          "Omni Loans | Pioneer Loans | Preferred Loans / PREFERRED CR",
          "Quick Help Loans | Red River Credit (REDRIVERCR) | RFFC FINANCIAL",
          "Security Finance | Southern Finance | Sun Loans | Sunset Financial",
          "Toledo Finance | Tower Loans",
          "— MILITARY —",
          "Military Star",
          "— SPECIALTY / OTHER —",
          "Goldman Sachs credit card ⚠️ (Apple Cards and GS Loans ARE accepted)",
          "Advance Financial | ALLEVIATE TAX LLC | KIKOFF | Opensky | Robinhood | Yendo",
          "HC ROYA / HYCITE / Royal Prestige | Matco Tools Financing / Matco Fin",
          "PINNACLE FINANCIAL GROUP | Popular Bank / Banco Popular (PR) | Snap On Credit",
        ],
      },
    ],
    steps: [
      {
        title: "Debt Eligibility",
        qs: [
          { id: "l1", q: "Is total enrolled debt at least $7,000?", guide: "Minimum total is $7,000. If not met, enrollment cannot proceed.", yesResult: "pass", noResult: "fail" },
          { id: "l2", q: "Is all enrolled debt unsecured or from the approved secured list (Republic Finance, Mariner, Regional, OneMain, Lendmark)?", guide: "Secured debt is only acceptable if client agrees on recorded call to lose collateral AND it's one of the listed lenders.", yesResult: "pass", noResult: "fail" },
          { id: "l3", q: "Are any federal/Navient student loans, SBA loans, timeshares, IRS/tax debts, alimony, casino debt, or overdraft accounts included?", guide: "These are always unacceptable. Remove them before proceeding.", yesResult: "fail", noResult: "pass" },
          { id: "l4", q: "Is there private student loan debt?", naLabel: "No private student loans", guide: "Private student loans must NOT exceed 25% of total debt. Client must no longer be enrolled in school. If co-signer exists, they must also enroll. NOT accepted in CA. Discover private student loans never accepted.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "l5", q: "Has each enrolled account made at least 1 payment?", guide: "Debt must have made a minimum of 1 payment before enrolling into the program.", yesResult: "pass", noResult: "fail" },
          { id: "l6", q: "Are any accounts in active or pending litigation?", naLabel: "No litigation", guide: "Accounts in litigation require approval from the Negotiations Manager — case by case.", yesResult: "warn", noResult: "pass", naResult: "pass" },
        ],
      },
      {
        title: "Client Qualification",
        qs: [
          { id: "l7", q: "Is the creditor score 500 or greater?", guide: "If below 500, contact the Affiliate Account Manager before proceeding.", yesResult: "pass", noResult: "warn" },
          { id: "l8", q: "Is the budget positive by at least $250?", guide: "Budget must be positive by a minimum of $250. Welcome Call will verify budget again.", yesResult: "pass", noResult: "fail" },
          { id: "l9", q: "Is there a co-applicant on this enrollment?", naLabel: "No co-applicant", guide: "Co-applicants must be present for all compliance calls. CA: all debts must be joint — non-joint debts need separate agreements.", yesResult: "warn", noResult: "pass", naResult: "pass" },
        ],
      },
      {
        title: "Discover Check",
        qs: [
          { id: "l10", q: "Is there Discover debt enrolled?", naLabel: "No Discover debt", guide: "Discover is the most litigious creditor and has specific requirements.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "l11", q: "Is Discover debt less than 60% of total enrolled debt?", guide: "Discover CANNOT exceed 60% of total enrolled debt. Contact Nichole Miller or Christine Davis for exceptions.", yesResult: "pass", noResult: "fail", showIf: { qid: "l10", answer: "yes" } },
          { id: "l12", q: "Is the draft amount at or above (Discover balance × 70%) ÷ 24?", guide: "Formula: Discover balance × 0.70 ÷ 24 = minimum draft. Example: $15,600 → $455/month minimum.", yesResult: "pass", noResult: "warn", showIf: { qid: "l10", answer: "yes" } },
        ],
      },
      {
        title: "California Rules",
        qs: [
          { id: "l13", q: "Is the client a California resident?", naLabel: "Not CA resident", guide: "CA has specific additional requirements including credit report age, 3-day rule, joint debts for co-applicants, no initial investment.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "l14", q: "Is the credit report or billing statement dated within the last 30 days?", guide: "CA requires the billing statement or credit report used for enrollment to be within 30 calendar days of the contract date.", yesResult: "pass", noResult: "fail", showIf: { qid: "l13", answer: "yes" } },
          { id: "l15", q: "If CA + co-applicant: Are ALL enrolled debts joint debts?", naLabel: "No co-applicant", guide: "In CA, all debts enrolled under a co-applicant must be joint. Non-joint debts need a separate agreement (does not count as two separate units for payout).", yesResult: "pass", noResult: "warn", naResult: "pass", showIf: { qid: "l13", answer: "yes" } },
          { id: "l16", q: "Is the initial $299 Legal Protection investment NOT being charged to this CA client?", guide: "CA clients cannot be charged the initial investment.", yesResult: "pass", noResult: "fail", showIf: { qid: "l13", answer: "yes" } },
        ],
      },
      {
        title: "Program Setup",
        qs: [
          { id: "l17", q: "Is the program length within the correct range for the total debt amount?", guide: "Check the program term chart. E.g., $15k–$25k → max 42 months. $120k+ are rev shared.", yesResult: "pass", noResult: "fail" },
          { id: "l18", q: "Are split payments (bi-monthly or semi-monthly) set up in Forth CRM?", guide: "Split payments are strongly recommended — goal is 80%+ of clients on split payments to improve retention.", yesResult: "pass", noResult: "warn" },
          { id: "l19", q: "Is the Legal Protection initial investment ($299) and correct monthly benefit set up?", guide: "$49/month if total debt under $20k, $59/month if over $20k. Not applicable for CA clients.", yesResult: "pass", noResult: "warn" },
        ],
      },
    ],
  },
  {
    id: "pinnacle",
    name: "Pinnacle Legal P.C.",
    shortName: "Pinnacle",
    accent: "text-violet-300",
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    fee: "27%",
    sections: [
      {
        title: "ℹ️ About Pinnacle",
        color: "border-violet-500/30 bg-violet-500/5",
        items: [
          "Pinnacle Legal P.C. shares the same debt regulations as Level Debt",
          "Key difference: fee percentage is 27% (vs Level Debt's 25%)",
          "Program length tiers are identical to Level Debt",
          "All Level Debt guidelines for acceptable/unacceptable debts apply equally",
          "The full Level Debt no-fly creditor list applies equally to Pinnacle",
          "California guidelines apply equally",
          "Discover rules apply equally",
        ],
      },
      {
        title: "🚫 Unacceptable Creditors (No-Fly List — same as Level Debt)",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "⚠️ SECURED ONLY — Unsecured accounts ARE accepted: Lendmark | Mariner Finance | OneMain | Regional Finance | Republic Finance",
          "— FURNITURE / RENT-TO-OWN —",
          "Acceptance Now | ACIMA | Koalafi | RENT-A CENTER",
          "Bobs Discount Furniture | Bobs Finance | Bobs Furniture",
          "Farmers Furniture (FRMRS FURN) | Nebraska Furniture",
          "— HOME IMPROVEMENT / SOLAR / HVAC FINANCING —",
          "Aqua Finance | Enerbank | Service Finance Company (SVCFIN / SRVFINCO)",
          "GoodLeap | Loan Pal | SOLAR MOSAIC | PowerPay | FUTURE GREEN SERVICES",
          "West Creek Financial",
          "— CREDIT UNIONS (NOT ACCEPTED) —",
          "All State Employee Credit Union / STATEEMP | STATE EMPLOYEES C U",
          "EMPOWER FCU | EDUC EMP CU | ESL Credit Union | Garden Federal Credit Union",
          "Fort Worth Credit Union / Forth Worth CU | Fortera Credit Union",
          "Golden One Credit Union | Hawaii CU | REDSTONE Credit Union | WSECU",
          "Local Government Federal Credit Union",
          "— FINANCE COMPANIES —",
          "AGCO Finance | Bell Finance | BHG Financial / BHG Money (all BHGs)",
          "Concord Servicing | Cornerstone Financial | CreditCentral | Credologi LLC",
          "DR Bank | FCRP Capital LLC | Heights Financial | Island Finance (PR)",
          "ISPC | Kabbage Loans | LENDKEY TECHNOLOGIES | LHPCC Trust I",
          "Omni Loans | Pioneer Loans | Preferred Loans / PREFERRED CR",
          "Quick Help Loans | Red River Credit (REDRIVERCR) | RFFC FINANCIAL",
          "Security Finance | Southern Finance | Sun Loans | Sunset Financial",
          "Toledo Finance | Tower Loans",
          "— MILITARY —",
          "Military Star",
          "— SPECIALTY / OTHER —",
          "Goldman Sachs credit card ⚠️ (Apple Cards and GS Loans ARE accepted)",
          "Advance Financial | ALLEVIATE TAX LLC | KIKOFF | Opensky | Robinhood | Yendo",
          "HC ROYA / HYCITE / Royal Prestige | Matco Tools Financing / Matco Fin",
          "PINNACLE FINANCIAL GROUP | Popular Bank / Banco Popular (PR) | Snap On Credit",
        ],
      },
      {
        title: "📅 Program Length (same as Level Debt)",
        color: "border-violet-500/30 bg-violet-500/5",
        items: [],
        table: {
          headers: ["Total Enrolled Debt", "Program Length"],
          rows: [
            ["Below $10,000", "12–24 months"],
            ["$10,000 – $12,500", "12–30 months"],
            ["$12,500 – $15,000", "12–36 months"],
            ["$15,000 – $25,000", "12–42 months"],
            ["$25,000 – $35,000", "12–48 months"],
            ["$35,000 – $50,000", "12–54 months"],
            ["$50,000+", "12–60 months"],
          ],
        },
      },
    ],
    steps: [], // uses Level Debt steps (same regulations, different fee)
  },
  {
    id: "arnoldsmith",
    name: "Arnold & Smith (Kuber)",
    shortName: "A&S",
    accent: "text-amber-300",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    fee: "Varies",
    sections: [
      {
        title: "✅ Debt Minimum Requirements",
        color: "border-emerald-500/30 bg-emerald-500/5",
        items: [
          "Minimum $5,000 of acceptable unsecured debt ($10,000 minimum if an exception is requested)",
          "$500 minimum account balance per enrolled account (or $250 minimum)",
          "$250 minimum monthly program payment for debt over $7,500 | $200 for $5k–$7.5k",
          "Accounts must be open 3+ months with at least 3 good-faith payments (full minimum monthly payment)",
          "TD Avant accounts require 9 good-faith payments — get written confirmation (text or email) if not met",
          "If 3 GFPs not made: get written confirmation from client via text or email before enrolling",
        ],
      },
      {
        title: "❌ Unacceptable Debts",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "Payday loans (unless on Acceptable Payday Lenders list)",
          "Personal loans with APR ≥ 40%",
          "Federally-backed student loans (Sallie Mae, Stafford, US Dept. of EDU)",
          "Debt settlement loans from a DS company (except F+ and C+ loans from FDR)",
          "Accounts in a Debt Management or Credit Counseling program",
          "Finance companies (A/C systems, solar, home furnishings, replacement windows)",
          "Military cards/accounts (Star, NEX, AAFES, Omni Financial)",
          "IRS income, state, or property taxes (including Tax Rescue)",
          "Auto, motorcycle, or boat loans",
          "Voluntary repossession of car, ATV, or boat",
          "Insurance premiums (auto, home, health)",
          "Mortgage or home equity loans | Home foreclosure or rent deficiency",
          "Business loans",
          "NSF fees, bank fees & associated fees",
          "Alimony, palimony, or child support",
          "Attorney's fees / bail bonds | Speeding tickets / fines",
          "Gambling debt | Timeshares",
        ],
      },
      {
        title: "🚫 No-Fly Creditors — Official List (Updated 06/24/26)",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "⛔ NO TRIBAL LENDERS — under any circumstances",
          "— PAYDAY / HIGH-RATE LENDERS (not on approved list) —",
          "Advanced America | American Web Loans | Atlas Credit Company (Atlas Loans)",
          "Big Picture Loans | Blue Trust Loans | Brookwood Loans | Cash, LLC",
          "Missouri Payday Loans | Money Mart | MyPayday Loan | NCP Finance",
          "Pay Day One | RSVP Loans | Shoreside Loans | Star",
          "Sun Loans | Sunup Financial | Time Investment Co | Versara Lending | West River",
          "Plain Green Loans (tribal) | Western Sky | LoanMart | NetCredit (if APR ≥ 40%)",
          "Any lender with APR ≥ 40% that is NOT on the A&S approved payday list",
          "— FINANCE / PERSONAL LOAN COMPANIES —",
          "Republic Finance | Mariner Finance | OneMain Financial (A&S only — OK for Level/Pinnacle)",
          "Regional Finance | Lendmark Financial | World Finance",
          "Security Finance | Tower Finance | Tower Loans | Toledo Finance",
          "First Consumers Financial | First Franklin | Government Loans | Group Bay Financial",
          "Kabbage | Lion Loans | Little Lake Lending | Maverick Finance | MBA Law Office",
          "Noble Finance | Pacific Finance | Paragon",
          "Clear Mountain Bank (WV) | Eloan/Banco Popular de Puerto Rico",
          "— HOME IMPROVEMENT / SOLAR / HVAC FINANCING —",
          "Aqua Finance | EnerBank | Service Finance Company (SRVFINCO) | Microf, LLC",
          "GreenSky | LoanPal | Mosaic | Dividend Finance | Renovate America (PACE)",
          "— MILITARY / SERVICEMEMBER ACCOUNTS —",
          "Military Star (AAFES) | Navy Exchange (NEX) | Marine Corps Exchange (MCX)",
          "Armed Forces Bank | Omni Financial (Military Loan) | Military Financial / Freedom First",
          "Pentagon Federal — exempt from no-fly but counts under Credit Union 60% mix rule",
          "— CATALOG / RETAIL INSTALLMENT COMPANIES —",
          "Nebraska Furniture Mart | RC Wiley | Farmers' Furniture | Midnight Velvet (catalogue)",
          "Munroe & Maine (catalogue) | Ashro (catalogue) | Fingerhut",
          "— CREDIT UNIONS —",
          "Pennsylvania Teachers Credit Union | Zia Credit Union",
          "All other CUs subject to 60% creditor mix rule — Navy Federal & Pentagon Federal exempt",
          "— CREDIT CARDS —",
          "Goldman Sachs credit card ⚠️ (Apple Cards and GS Loans ARE accepted)",
          "— OTHER INELIGIBLE DEBT TYPES —",
          "IRS / State Tax debts | SBA / Federal business loans | Federal student loans (Navient, Nelnet, MOHELA, etc.)",
          "Timeshares | Alimony / Child support | Attorney fees / Bail bonds | Traffic tickets / Fines",
          "Gambling debts | Insurance premiums | Mortgage / HELOC / Home equity lines",
          "Auto loans / Boat / Motorcycle (secured — unless deficiency balance with letter)",
          "Active debt management program accounts | NSF/overdraft fees",
          "General secured debts — reviewed case by case; submit TIL for A&S review",
          "Les Schwab (auto retailer credit)",
        ],
      },
      {
        title: "✅ Acceptable Payday Lenders",
        color: "border-emerald-500/30 bg-emerald-500/5",
        items: [
          "Cash America | Cash Central | CashNetUSA | Cash 1 | Cash & Go | Cash City",
          "Check 'N Go | Check Cashing USA | Check$mart | Check N Go",
          "Dollar Loan | Easy Money | Great Plains Lending | iLoan",
          "King of Cash | KwikCash | LoanMe | Mobilloans | Plain Green LLC",
          "QC Financial Services | Quick Cash | Quick Loans | Rise",
          "Speedy Cash (in collections) | 1st Virginia | CA Budget Finance | CA Check Cashing",
        ],
      },
      {
        title: "💳 Creditor Mix Rules",
        color: "border-violet-500/30 bg-violet-500/5",
        items: [
          "Discover, Happy Money, and Credit Union accounts CANNOT exceed 60% of total enrolled debt",
          "Navy Federal and Pentagon Federal Credit Unions do NOT fall under the Credit Union guideline",
          "Loan/Preferred Debts — agent must get verbal confirmation from client that debt is unsecured",
          "Affirm Accounts — must be separated into individual tradelines; request TIL to get balances",
          "Secured debts — eligible if attached to negligible items; vehicle repossessions OK with deficiency letter; all secured debts require signed secured waiver",
          "REV vs INST distinction: Same creditor with both revolving and installment accounts = 2 creditors",
        ],
      },
      {
        title: "📋 Client Qualification",
        color: "border-amber-500/30 bg-amber-500/5",
        items: [
          "Income Validation field must show $100 or more",
          "Complete budget form — client must be able to afford the program",
          "Budget deficit = does NOT qualify",
          "Program is hardship-based — document client's specific financial hardship",
          "Active duty military: must have commanding officer approval to enroll",
          "Active/former military OR current Federal Government employee: MUST confirm if they have an active security clearance — if confirmed, explain ALL risks involved",
          "Right to Offset: If client has accounts with their bank, advise them to change banks",
          "Enroll ALL eligible accounts — leaving eligible accounts outside program negatively affects client",
        ],
      },
      {
        title: "📅 Program Term Limits",
        color: "border-sky-500/30 bg-sky-500/5",
        items: [],
        table: {
          headers: ["Total Enrolled Debt", "Max Term Length"],
          rows: [
            ["$5,000 – $15,000", "36 months"],
            ["$16,000 – $30,000", "42 months"],
            ["$31,000 – $50,000", "48 months"],
            ["$50,000+", "54 months"],
          ],
        },
        note: "Prior approval required for programs over 60 months. Provide disclaimer for extended programs.",
      },
      {
        title: "📊 Settlement Percentage Terms",
        color: "border-teal-500/30 bg-teal-500/5",
        items: [
          "All program settlement percentage terms must be 55% or higher",
          "AMEX, Discover, Payday, Happy Money, Medical, CU accounts = 25–49% of total debt → set terms at 60%",
          "AMEX, Discover, Payday, Happy Money, Medical, CU accounts = 50–60% of total debt → set terms at 65%",
          "Contact A&S for ANY exceptions PRIOR to enrollment",
          "REV vs INST exception: same creditor with different account types counts as separate creditors",
        ],
      },
      {
        title: "🏦 Draft Dates & Banking Info (Updated 06/24/26)",
        color: "border-cyan-500/30 bg-cyan-500/5",
        items: [
          "1st draft must be scheduled at least 7 business days out — no further than 21 days",
          "All drafts begin processing the BUSINESS DAY BEFORE the actual scheduled draft date",
          "Draft date change requests must be submitted at least 3 business days before the scheduled draft date",
          "All draft date or banking information change requests require a direct phone call to the client's CSR",
        ],
      },
    ],
    steps: [
      {
        title: "Debt Eligibility",
        qs: [
          { id: "as1", q: "Is total enrolled debt at least $5,000 (or $10,000 if requesting exception)?", guide: "Minimum is $5,000 of acceptable unsecured debt. Exception requests require $10,000 minimum.", yesResult: "pass", noResult: "fail" },
          { id: "as2", q: "Does every enrolled account meet the minimum balance? ($500 min, or $250 absolute min)", guide: "Each enrolled account must have at least $500 balance unless another $500+ account with the same creditor is enrolled. Absolute minimum is $250.", yesResult: "pass", noResult: "warn" },
          { id: "as3", q: "Are any federally-backed student loans included (Sallie Mae, Stafford, US Dept. of EDU)?", guide: "These are always unacceptable. Remove before proceeding.", yesResult: "fail", noResult: "pass" },
          { id: "as4", q: "Are any business loans, mortgage/home equity, auto/boat/motorcycle loans, or insurance premiums included?", guide: "All of these are unacceptable debt types.", yesResult: "fail", noResult: "pass" },
          { id: "as5", q: "Are any military accounts (Star, NEX, AAFES, Omni Financial), IRS/tax debts, gambling, timeshares included?", guide: "These are always unacceptable.", yesResult: "fail", noResult: "pass" },
          { id: "as6", q: "Are there any payday loans? If yes, are they ALL on the Acceptable Payday Lenders list?", naLabel: "No payday loans", guide: "Only specific approved payday lenders are acceptable. No tribal lenders under any circumstances.", yesResult: "pass", noResult: "fail", naResult: "pass" },
          { id: "as7", q: "Are there any no-fly creditors included? (Goldman Sachs/Apple Card, Republic Finance, Mariner Finance, etc.)", guide: "Verify against the full no-fly list. Secured debts need case-by-case review — submit TIL for review.", yesResult: "fail", noResult: "pass" },
        ],
      },
      {
        title: "Good Faith Payments",
        qs: [
          { id: "as8", q: "Have all accounts been open for 3+ months and have at least 3 good-faith payments?", guide: "Good faith payment = full minimum monthly payment. If not met, need written confirmation from client (text or email) that they will make required GFPs before enrolling.", yesResult: "pass", noResult: "warn" },
          { id: "as9", q: "Any TD Avant accounts? If yes, do they have 9 good-faith payments?", naLabel: "No TD Avant accounts", guide: "TD Avant requires 9 GFPs. If not met, must obtain written confirmation from client via text or email.", yesResult: "pass", noResult: "warn", naResult: "pass" },
        ],
      },
      {
        title: "Creditor Mix",
        qs: [
          { id: "as10", q: "Is Discover + Happy Money + Credit Union debt under 60% of total enrolled?", naLabel: "None of these in file", guide: "Navy Federal and Pentagon Federal Credit Unions do NOT count under this rule. All other CUs do.", yesResult: "pass", noResult: "fail", naResult: "pass" },
          { id: "as11", q: "Any Affirm accounts? If yes, are they separated into individual tradelines with TIL requested?", naLabel: "No Affirm accounts", guide: "All Affirm accounts must be separated into their own tradelines. Request TIL to determine individual balances.", yesResult: "pass", noResult: "warn", naResult: "pass" },
          { id: "as12", q: "Any secured debts? If yes, is there a deficiency letter and signed secured waiver?", naLabel: "No secured debts", guide: "Secured debts eligible only if attached to negligible items. Vehicle repossessions need deficiency letter. All secured debts need signed secured waiver.", yesResult: "pass", noResult: "fail", naResult: "pass" },
          { id: "as13", q: "For mixed REV/INST accounts with same creditor — are they counted as separate creditors?", naLabel: "No mixed account types", guide: "Same creditor with both revolving (REV) and installment (INST) accounts counts as 2 creditors for creditor mix calculation.", yesResult: "pass", noResult: "warn", naResult: "pass" },
        ],
      },
      {
        title: "Client Qualification",
        qs: [
          { id: "as14", q: "Does the Income Validation field show $100 or more?", guide: "A file must have $100 or more listed in Income Validation to be reconciled.", yesResult: "pass", noResult: "fail" },
          { id: "as15", q: "Is the budget form complete and showing no deficit?", guide: "A client does not qualify for enrollment if there is a budget deficit.", yesResult: "pass", noResult: "fail" },
          { id: "as16", q: "Is the client's specific financial hardship documented in the file?", guide: "The program is hardship-based. All enrollments require documented financial hardship.", yesResult: "pass", noResult: "fail" },
          { id: "as17", q: "Is the client active/former military OR a current Federal Government employee?", naLabel: "None of the above", guide: "Active duty military needs commanding officer approval to enroll. Active/former military OR current Federal Government employees: MUST confirm if they have an active security clearance — if confirmed, explain ALL risks of enrolling in a debt settlement program.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "as18", q: "Does the client have bank accounts with any of the enrolled creditors (Right to Offset risk)?", naLabel: "No overlap", guide: "Banks can take money from client's checking/savings without notice to bring account current. Advise clients to change banks if this applies.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "as19", q: "Are ALL eligible accounts enrolled in the program?", guide: "Leaving eligible accounts outside the program can negatively affect the client. With 2 accounts at same creditor, enrolling only 1 can cause creditor to close the other.", yesResult: "pass", noResult: "warn" },
        ],
      },
      {
        title: "Program Terms & Settlement",
        qs: [
          { id: "as20", q: "Is the program term within the allowed maximum for the total debt amount?", guide: "Check the term chart: $5k–$15k = 36 months max, $16k–$30k = 42 months max, $31k–$50k = 48 months max, $50k+ = 54 months max. Programs over 60 months need prior approval.", yesResult: "pass", noResult: "fail" },
          { id: "as21", q: "Is the program settlement percentage 55% or higher?", guide: "All settlement percentage terms must be 55% or higher. Check AMEX/Discover/Payday/Happy Money/Medical/CU mix for additional term rules (60% or 65% terms required).", yesResult: "pass", noResult: "fail" },
          { id: "as22", q: "If AMEX/Discover/Payday/Happy Money/Medical/CU are 50–60% of total — are terms set to 65%?", naLabel: "These creditors under 50%", guide: "25–49% of total enrolled → set terms at 60%. 50–60% of total enrolled → set terms at 65%. Contact A&S for exceptions PRIOR to enrollment.", yesResult: "pass", noResult: "warn", naResult: "pass" },
          { id: "as23", q: "Is the 1st draft scheduled at least 7 business days out and no more than 21 days out?", guide: "1st draft must be at least 7 business days from enrollment, no further than 21 days. Important: drafts begin processing the BUSINESS DAY BEFORE the scheduled draft date — warn clients accordingly.", yesResult: "pass", noResult: "warn" },
        ],
      },
    ],
  },
];

export type SearchableItem = {
  id: string;
  backend: string;
  backendId: string;
  section: string;
  text: string;
};

export function buildSearchIndex(): SearchableItem[] {
  const items: SearchableItem[] = [];
  for (const b of backends) {
    for (const s of b.sections) {
      for (const item of s.items) {
        items.push({ id: `${b.id}-${s.title}-${item.slice(0, 20)}`, backend: b.name, backendId: b.id, section: s.title, text: item });
      }
      if (s.table) {
        for (const row of s.table.rows) {
          items.push({ id: `${b.id}-${s.title}-tbl-${row[0]}`, backend: b.name, backendId: b.id, section: s.title, text: row.join(" — ") });
        }
      }
    }
  }
  return items;
}
