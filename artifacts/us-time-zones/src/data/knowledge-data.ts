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
        title: "✅ Debt Minimum Requirements (Step 1)",
        color: "border-emerald-500/30 bg-emerald-500/5",
        items: [
          "Minimum $5,000 of acceptable unsecured debt ($10,000 minimum if an exception is requested)",
          "$500 minimum account balance per enrolled account — unless the same creditor has another $500+ balance enrolled",
          "Absolute minimum account balance floor is $250",
          "$250 minimum monthly program payment for debt over $7,500 | $200 for $5,000–$7,500",
          "Accounts must be open for at least 3 months AND have at least 3 good-faith payments (GFP = full minimum monthly payment)",
          "If 3 GFPs have NOT been made: get written confirmation from client via TEXT or EMAIL that they will make the required GFPs before enrolling",
          "TD Avant: requires 9 good-faith payments — if not met, must obtain written confirmation from client (text or email) that they will complete the GFPs",
        ],
      },
      {
        title: "❌ Unacceptable Debts (Step 12)",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "Payday loans — UNLESS specifically listed as acceptable on the approved payday lenders list",
          "Personal loans with APR ≥ 40%",
          "Federally-backed student loans (Sallie Mae, Stafford, U.S. Dept. of EDU)",
          "Debt settlement loans from a debt settlement company — EXCEPT F+ and C+ loans from FDR",
          "Accounts currently enrolled in Debt Management or Credit Counseling",
          "Finance companies (A/C systems, replacement windows, solar, home furnishings, etc.)",
          "Military cards/accounts (Star, NEX, AAFES, Omni Financial)",
          "IRS income, state, or property taxes — including tax-loan lenders such as Tax Rescue",
          "Auto, motorcycle, or boat loans",
          "Voluntary repossession of a car, ATV, or boat",
          "Insurance premiums (auto, home, health)",
          "Mortgage or home equity loans",
          "Home foreclosure or rent deficiency balances",
          "Business loans",
          "NSF fees, bank fees, associated fees",
          "Alimony, palimony, child support",
          "Attorney's fees / bail bonds",
          "Speeding tickets / fines",
          "Timeshares",
        ],
      },
      {
        title: "🚫 No-Fly Creditors — Official A&S List",
        color: "border-red-500/30 bg-red-500/5",
        items: [
          "⛔ NO TRIBAL LENDERS — under any circumstances",
          "— PAYDAY / HIGH-RATE LENDERS (not on approved list) —",
          "Advanced America | American Web Loans | Atlas Credit Company (Atlas Loans)",
          "Big Picture Loans | Blue Trust Loans | Brookwood Loans | Cash, LLC",
          "Missouri Payday Loans | Money Mart | MyPayday Loan | NCP Finance",
          "Pay Day One | RSVP Loans | Shoreside Loans | Sun Loans | Sunup Financial",
          "Time Investment Co | Versara Lending | West River | World Finance",
          "— CATALOGUE / RETAIL INSTALLMENT COMPANIES —",
          "Ashro (Catalogue) | Farmers' Furniture | Midnight Velvet (Catalogue)",
          "Munroe Maine (Catalogue) | Nebraska Furniture | RC Wiley",
          "— FINANCE COMPANIES —",
          "First Consumers Financial | First Franklin | Government Loans | Group Bay Financial",
          "Kabbage | Les Schwab | Lion Loans | Little Lake Lending | Maverick Finance | MBA Law Office",
          "Microf, LLC | Noble Finance | Pacific Finance | Paragon",
          "Security Finance | Service Finance Co. (SRVFINCO) | Toledo Finance | Tower Finance | Tower Loans",
          "— HOME IMPROVEMENT / SOLAR / HVAC FINANCING —",
          "Aqua Finance | EnerBank",
          "— BANKING —",
          "Armed Forces Bank | Clear Mountain Bank (WV) | Eloan / Banco Popular de Puerto Rico",
          "— MILITARY / SERVICEMEMBER ACCOUNTS —",
          "Military Star | NEX | Omni Financial (Military Loan) | Star",
          "— CREDIT UNIONS —",
          "Pennsylvania Teachers Credit Union | Zia Credit Union",
          "⚠️ Navy Federal and Pentagon Federal Credit Unions do NOT fall under Credit Union guidelines — they are EXEMPT",
          "All other Credit Unions are subject to the 60% creditor mix rule (Step 11)",
        ],
      },
      {
        title: "✅ Acceptable Payday Lenders (Step 14)",
        color: "border-emerald-500/30 bg-emerald-500/5",
        items: [
          "1st Virginia | CA Budget Finance | CA Check Cashing | Cash & Go | Cash 1 | Cash America",
          "Cash Call | Cash Central | Cash City | CashNetUSA | Check 'N Go | Check Cashing USA | Check$mart",
          "Dollar Loan | Easy Money | Great Plains Lending | iLoan | King of Cash | KwikCash",
          "LoanMe | Mobilloans | Plain Green LLC | QC Financial Services | Quick Cash | Quick Loans",
          "Rise | Speedy Cash (in collections only)",
          "Secured payday debt: case-by-case review — submit TIL. No tribal lenders.",
        ],
      },
      {
        title: "💳 Creditor Mix & Special Accounts (Step 11)",
        color: "border-violet-500/30 bg-violet-500/5",
        items: [
          "Discover + Happy Money + Credit Union accounts CANNOT exceed 60% of total enrolled debt",
          "⚠️ Navy Federal and Pentagon Federal Credit Unions do NOT fall under the Credit Union guideline",
          "Loan/Preferred Debts — agent must obtain VERBAL confirmation from client that the debt is unsecured",
          "Affirm Accounts — EVERY Affirm account must be separated into its own individual tradeline; sales rep must request a TIL to determine the balance of EACH account",
          "Secured debts — eligible if attached to negligible items; vehicle repossessions acceptable with a deficiency letter; ALL secured debts require a signed secured waiver; submit TIL for A&S review",
          "REV vs INST: Same creditor with both revolving and installment accounts = counted as 2 separate creditors for creditor mix purposes",
        ],
      },
      {
        title: "📋 Client Qualification (Steps 3–7)",
        color: "border-amber-500/30 bg-amber-500/5",
        items: [
          "Step 3 — Enroll ALL eligible unsecured accounts; leaving eligible accounts outside the program may negatively affect the client; if 2 accounts with same creditor and only 1 enrolled, the creditor may close the unenrolled account",
          "Step 4 — Right to Offset: if any enrolled account is backed by the client's own bank, the bank may take money from checking/savings without advance notice — advise client to CHANGE BANKS",
          "Step 5 — Security Clearance: if client is active military, former military, or current Federal Government employee — ask if they have an active security clearance; if YES → MUST explain ALL risks involved with enrolling in a debt settlement program",
          "Step 5 — Active-duty military with security clearance: client needs approval from commanding officer before enrollment",
          "Step 6 — Financial Hardship: client must be experiencing financial difficulty; document the client's SPECIFIC financial hardship in the file; client is NOT eligible if no financial hardship exists",
          "Step 7 — Budget: complete the budget form; Income Validation field must show $100 or more; if under $100, file cannot be reconciled — fix budget first",
          "Step 7 — Budget deficit = client does NOT qualify for enrollment",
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
        title: "Step 1 — Debt Minimum",
        qs: [
          { id: "as1", q: "Is total enrolled debt at least $5,000 of acceptable unsecured debt?", guide: "Minimum is $5,000 acceptable unsecured debt. If requesting an exception, the minimum is $10,000.", yesResult: "pass", noResult: "fail" },
          { id: "as2", q: "Does every enrolled account meet the minimum balance? ($500 min per account, or $250 absolute floor)", guide: "Each enrolled account needs at least $500 balance UNLESS the same creditor has another $500+ account enrolled. Absolute minimum floor is $250.", yesResult: "pass", noResult: "warn" },
          { id: "as3", q: "Does the monthly program payment meet the minimum? ($250 for debt >$7,500 | $200 for $5k–$7.5k)", guide: "$250 minimum monthly payment when total debt exceeds $7,500. $200 minimum for $5,000–$7,500 range.", yesResult: "pass", noResult: "fail" },
        ],
      },
      {
        title: "Step 2 — Good Faith Payments (GFPs)",
        qs: [
          { id: "as4", q: "Have all accounts been open for at least 3 months?", guide: "Accounts must be open a minimum of 3 months before enrollment.", yesResult: "pass", noResult: "fail" },
          { id: "as5", q: "Has the client made at least 3 good-faith payments (GFPs) on all accounts?", guide: "GFP = the FULL minimum monthly payment. If not met, must obtain WRITTEN confirmation from client via TEXT or EMAIL that they will make the required GFPs before proceeding.", yesResult: "pass", noResult: "warn" },
          { id: "as6", q: "Any TD Avant accounts? If yes, have they received 9 good-faith payments?", naLabel: "No TD Avant accounts", guide: "TD Avant requires 9 GFPs (FULL minimum monthly payment each). If not met, must obtain written confirmation from client via text or email.", yesResult: "pass", noResult: "warn", naResult: "pass" },
        ],
      },
      {
        title: "Step 3 — All Eligible Accounts",
        qs: [
          { id: "as7", q: "Are ALL eligible unsecured accounts being enrolled in the program?", guide: "Advise client to enroll ALL eligible unsecured accounts. Leaving eligible accounts outside may negatively affect the program. If 2 accounts exist with the same creditor and only 1 is enrolled, the creditor may close the unenrolled account.", yesResult: "pass", noResult: "warn" },
        ],
      },
      {
        title: "Step 4 — Right-to-Offset Banking Risk",
        qs: [
          { id: "as8", q: "Is any enrolled account backed by the client's own bank (Right to Offset)?", naLabel: "No bank overlap", guide: "The bank may have the right to take money from the client's checking/savings WITHOUT advance notice to bring the account current. If this applies, ADVISE THE CLIENT TO CHANGE BANKS.", yesResult: "warn", noResult: "pass", naResult: "pass" },
        ],
      },
      {
        title: "Step 5 — Security Clearance Check",
        qs: [
          { id: "as9", q: "Is the client active military, former military, or a current Federal Government employee?", naLabel: "None of the above", guide: "If yes, you must ask whether they have an active security clearance.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "as10", q: "If military/fed gov employee — do they have an active security clearance?", naLabel: "Not applicable", guide: "If they have an active security clearance, you MUST explain ALL risks involved with enrolling in a debt settlement program. Active-duty military also requires approval from their commanding officer before enrollment.", yesResult: "warn", noResult: "pass", naResult: "pass" },
          { id: "as11", q: "If active-duty military with security clearance — has commanding officer approval been obtained?", naLabel: "Not active-duty military", guide: "Active-duty military clients MUST obtain approval from their commanding officer before they can be enrolled.", yesResult: "pass", noResult: "fail", naResult: "pass" },
        ],
      },
      {
        title: "Step 6 — Financial Hardship",
        qs: [
          { id: "as12", q: "Is the client experiencing a documented financial hardship?", guide: "The program is hardship-based. Client is NOT eligible if there is no financial hardship. Document the client's SPECIFIC financial hardship in the file.", yesResult: "pass", noResult: "fail" },
        ],
      },
      {
        title: "Step 7 — Budget",
        qs: [
          { id: "as13", q: "Does the Income Validation field show $100 or more?", guide: "A file cannot be reconciled until Income Validation shows $100 or more. Complete or fix the budget first.", yesResult: "pass", noResult: "fail" },
          { id: "as14", q: "Does the budget show the client can afford the program (no deficit)?", guide: "A budget deficit = client does NOT qualify. Thoroughly explain and document the client's hardship.", yesResult: "pass", noResult: "fail" },
        ],
      },
      {
        title: "Step 8 — Program Term",
        qs: [
          { id: "as15", q: "Is the proposed program term within the allowed maximum for the total debt amount?", guide: "$5k–$15k = 36 months max | $16k–$30k = 42 months max | $31k–$50k = 48 months max | $50k+ = 54 months max. Programs over 60 months require PRIOR A&S approval. Provide client with extended-program disclaimer. Contact A&S BEFORE enrollment for exceptions.", yesResult: "pass", noResult: "fail" },
          { id: "as16", q: "Are accounts classified by creditor AND account type (REV vs INST counted separately)?", guide: "REVOLVING ≠ INSTALLMENT for creditor-count purposes. Example: 3 Discover accounts (2 REV + 1 INST) = treated as a TWO-CREDITOR file.", yesResult: "pass", noResult: "warn" },
        ],
      },
      {
        title: "Step 9 — Settlement Percentage",
        qs: [
          { id: "as17", q: "Are ALL program settlement percentage terms 55% or higher?", guide: "All terms must be 55% or higher. Adjust terms if any are below this threshold.", yesResult: "pass", noResult: "fail" },
          { id: "as18", q: "Do AMEX, Discover, Payday, Happy Money, Medical, or CU accounts represent 25–49% of total debt? If yes, are terms set to 60%?", naLabel: "These creditors under 25% or over 60%", guide: "When AMEX/Discover/Payday/Happy Money/Medical/CU accounts = 25–49% of total enrolled debt → set terms at 60%.", yesResult: "pass", noResult: "warn", naResult: "pass" },
          { id: "as19", q: "Do AMEX, Discover, Payday, Happy Money, Medical, or CU accounts represent 50–60% of total debt? If yes, are terms set to 65%?", naLabel: "These creditors not in 50–60% range", guide: "When AMEX/Discover/Payday/Happy Money/Medical/CU accounts = 50–60% of total enrolled debt → set terms at 65%. Contact A&S for ANY exceptions PRIOR to enrollment.", yesResult: "pass", noResult: "warn", naResult: "pass" },
        ],
      },
      {
        title: "Step 10 — Initial Draft Setup",
        qs: [
          { id: "as20", q: "Is the first draft scheduled 7–21 business days out?", guide: "First draft must be at least 7 business days out and no further than 21 business days. If outside this range, fix the draft date.", yesResult: "pass", noResult: "warn" },
          { id: "as21", q: "Has the client been warned that drafts begin processing the BUSINESS DAY BEFORE the scheduled date?", guide: "Drafts begin processing the business day BEFORE the actual scheduled draft date. Clients must be aware of this.", yesResult: "pass", noResult: "warn" },
          { id: "as22", q: "Any draft-date or banking info change requests? If yes, submitted 3+ business days before scheduled draft?", naLabel: "No changes requested", guide: "Draft date/banking change requests must be submitted at least 3 business days BEFORE the scheduled draft date. ALL draft-date or banking information changes require a DIRECT PHONE CALL to the client's CSR.", yesResult: "pass", noResult: "fail", naResult: "pass" },
        ],
      },
      {
        title: "Step 11 — Creditor Mix & Special Accounts",
        qs: [
          { id: "as23", q: "Is Discover + Happy Money + Credit Union debt at or below 60% of total enrolled debt?", naLabel: "None of these in file", guide: "These three combined CANNOT exceed 60% of total enrolled debt. Navy Federal and Pentagon Federal Credit Unions are EXEMPT from this rule.", yesResult: "pass", noResult: "fail", naResult: "pass" },
          { id: "as24", q: "Any Affirm accounts? If yes, is each separated into its own tradeline with TIL requested?", naLabel: "No Affirm accounts", guide: "EVERY Affirm account must be separated into its own tradeline. The sales rep must request a TIL to determine the balance of EACH account.", yesResult: "pass", noResult: "warn", naResult: "pass" },
          { id: "as25", q: "Any Loan/Preferred Debt? If yes, has verbal confirmation been obtained that the debt is unsecured?", naLabel: "No loan/preferred debt", guide: "Must obtain VERBAL confirmation from client that the debt is unsecured before enrolling.", yesResult: "pass", noResult: "warn", naResult: "pass" },
          { id: "as26", q: "Any secured debts? If yes, is TIL submitted and signed secured waiver obtained?", naLabel: "No secured debts", guide: "Secured debts may be eligible if attached to negligible items. Vehicle repossessions are acceptable with a deficiency letter. ALL secured debts require a signed secured waiver. Submit TIL for A&S review.", yesResult: "pass", noResult: "fail", naResult: "pass" },
        ],
      },
      {
        title: "Step 12 — Unacceptable Debt Check",
        qs: [
          { id: "as27", q: "Are any federally-backed student loans included (Sallie Mae, Stafford, US Dept. of EDU)?", guide: "Always unacceptable. Remove before proceeding.", yesResult: "fail", noResult: "pass" },
          { id: "as28", q: "Are any of the following included: business loans, mortgage/HELOC, auto/boat/motorcycle loans, insurance premiums, voluntary repos, NSF fees, alimony/child support, attorney fees, tickets/fines, or timeshares?", guide: "All of these are unacceptable debt types per the flowchart.", yesResult: "fail", noResult: "pass" },
          { id: "as29", q: "Any debt settlement loans from a DS company (excluding FDR F+/C+) or accounts in debt management/credit counseling?", guide: "DS loans are unacceptable EXCEPT F+ and C+ loans from FDR. Accounts in debt management or credit counseling programs cannot be enrolled.", yesResult: "fail", noResult: "pass" },
          { id: "as30", q: "Are any finance company debts included (solar, HVAC, windows, home furnishings)?", guide: "Finance companies are unacceptable (e.g., A/C systems, replacement windows, solar, home furnishings).", yesResult: "fail", noResult: "pass" },
          { id: "as31", q: "Are any personal loans with APR ≥ 40% included?", guide: "Personal loans with APR of 40% or higher are unacceptable.", yesResult: "fail", noResult: "pass" },
        ],
      },
      {
        title: "Step 13 — No-Fly Creditors",
        qs: [
          { id: "as32", q: "Are there any No-Fly creditors in the file? (Advanced America, World Finance, Security Finance, Tower Finance/Loans, etc.)", guide: "Check the full No-Fly creditor list. Do NOT enroll any no-fly creditor debt. No tribal lenders under any circumstances.", yesResult: "fail", noResult: "pass" },
        ],
      },
      {
        title: "Step 14 — Payday Loan Check",
        qs: [
          { id: "as33", q: "Any payday loans in the file? If yes, is the lender on the Acceptable Payday Lenders list?", naLabel: "No payday loans", guide: "Payday loans are only acceptable if the lender is specifically on the approved list. No tribal lenders. Secured payday debt = case-by-case, submit TIL.", yesResult: "pass", noResult: "fail", naResult: "pass" },
        ],
      },
      {
        title: "Step 15 — Final Quality Check",
        qs: [
          { id: "as34", q: "Minimum debt requirement ($5,000) satisfied?", guide: "Step 1 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as35", q: "Account balance requirements ($500/$250) satisfied?", guide: "Step 1 confirmation.", yesResult: "pass", noResult: "warn" },
          { id: "as36", q: "Monthly program payment minimum satisfied?", guide: "Step 1 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as37", q: "Accounts open 3+ months with required GFPs completed OR written confirmation obtained?", guide: "Step 2 confirmation. GFP = full minimum monthly payment.", yesResult: "pass", noResult: "warn" },
          { id: "as38", q: "TD Avant 9-GFP rule checked?", guide: "Step 2 confirmation.", yesResult: "pass", noResult: "warn" },
          { id: "as39", q: "All eligible unsecured accounts included in the program?", guide: "Step 3 confirmation.", yesResult: "pass", noResult: "warn" },
          { id: "as40", q: "Right-to-Offset risk checked and client advised to change banks if applicable?", guide: "Step 4 confirmation.", yesResult: "pass", noResult: "warn" },
          { id: "as41", q: "Security clearance checked (if client is military or federal government employee)?", guide: "Step 5 confirmation.", yesResult: "pass", noResult: "warn" },
          { id: "as42", q: "Military commanding-officer approval obtained if applicable?", guide: "Step 5 confirmation — active-duty military only.", yesResult: "pass", noResult: "fail" },
          { id: "as43", q: "Financial hardship documented in the file?", guide: "Step 6 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as44", q: "Budget completed, $100+ Income Validation confirmed, no budget deficit?", guide: "Steps 6–7 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as45", q: "Program term within allowed limit AND any required A&S exception approved?", guide: "Step 8 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as46", q: "Settlement percentage ≥55% and special creditor percentages (60%/65%) applied correctly?", guide: "Step 9 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as47", q: "Initial draft 7–21 business days out and all draft timing rules satisfied?", guide: "Step 10 confirmation.", yesResult: "pass", noResult: "warn" },
          { id: "as48", q: "Creditor mix ≤60% for Discover/Happy Money/CU | Affirm separated | TIL obtained where required | Secured waiver signed?", guide: "Step 11 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as49", q: "No unacceptable debt, no No-Fly creditor, and no tribal lender in the file?", guide: "Steps 12–14 confirmation.", yesResult: "pass", noResult: "fail" },
          { id: "as50", q: "All necessary documentation is in the file?", guide: "Final gate before enrollment. If all pass → proceed with enrollment. If any fail → identify the failed requirement, fix it, and re-run the flowchart.", yesResult: "pass", noResult: "fail" },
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
