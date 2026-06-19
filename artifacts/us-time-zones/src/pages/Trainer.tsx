import { useState, useEffect } from "react";
import { GraduationCap, CheckCircle2, XCircle, ChevronRight, RotateCcw, Star, BookOpen, Zap } from "lucide-react";

interface Question {
  q: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface Module {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  questions: Question[];
}

const MODULES: Module[] = [
  {
    id: "level-debt",
    title: "Level Debt Rules",
    description: "Eligibility minimums, acceptable/unacceptable debts, program terms, and key rules.",
    icon: "📋",
    color: "from-sky-600/25 to-sky-800/10 border-sky-500/20",
    questions: [
      {
        q: "What is the minimum total debt required for Level Debt enrollment?",
        options: ["$5,000", "$7,000", "$7,500", "$10,000"],
        answer: 1,
        explanation: "Level Debt requires a minimum of $7,000 total debt. (Arnold & Smith requires $5,000.)",
      },
      {
        q: "What is the Level Debt program fee percentage?",
        options: ["20%", "24%", "25%", "27%"],
        answer: 2,
        explanation: "Level Debt charges a 25% fee. Pinnacle Legal charges 27%. Kuber charges 20%.",
      },
      {
        q: "Are federal student loans eligible for Level Debt enrollment?",
        options: ["Yes, all student loans", "Yes, but only if ≤25% of total debt", "No — federal student loans are never eligible", "Yes, if the client is no longer in school"],
        answer: 2,
        explanation: "Federal/Navient student loans are never eligible for Level Debt. Private student loans may qualify under strict conditions (not CA, not Discover-issued, client no longer in school, ≤25% of total).",
      },
      {
        q: "What is the Discover rule for Level Debt enrollments?",
        options: ["Discover is a no-fly creditor", "Discover cannot exceed 50% of total debt", "Discover cannot exceed 60% of total debt", "Discover has no special restrictions"],
        answer: 2,
        explanation: "Discover cannot exceed 60% of total debt on Level Debt. Draft = (Discover balance × 70%) ÷ 24.",
      },
      {
        q: "For a Level Debt client with $20,000–$25,000 in debt, what is the maximum program term?",
        options: ["36 months", "42 months", "48 months", "54 months"],
        answer: 1,
        explanation: "$15k–$25k enrollments have a maximum term of 42 months under Level Debt guidelines.",
      },
      {
        q: "Is a repossession (no vehicle) acceptable for Level Debt?",
        options: ["Never", "Yes, it is acceptable", "Only if it's under $5,000", "Only with manager approval"],
        answer: 1,
        explanation: "Repossessions (without vehicle) are acceptable for Level Debt. Auto loans are not.",
      },
      {
        q: "What is the budget requirement for Level Debt enrollment?",
        options: ["Budget must be $0 or positive", "Budget must be positive by $250+", "Budget must be positive by $100+", "No budget requirement"],
        answer: 1,
        explanation: "Level Debt requires the client's budget to be positive by $250+ and a creditor score of 500+.",
      },
      {
        q: "Is OneMain Financial an acceptable creditor for Level Debt?",
        options: ["No — it's on the no-fly list", "Yes — all accounts are accepted", "Yes — but only unsecured accounts", "Only with a deficiency letter"],
        answer: 2,
        explanation: "OneMain is a secured-only exclusion: unsecured OneMain accounts ARE accepted; secured accounts are not.",
      },
    ],
  },
  {
    id: "arnold-smith",
    title: "Arnold & Smith (Kuber)",
    description: "A&S-specific rules: minimums, good-faith payments, no-fly creditors, and settlement %.",
    icon: "⚖️",
    color: "from-emerald-600/25 to-emerald-800/10 border-emerald-500/20",
    questions: [
      {
        q: "What is the minimum debt for Arnold & Smith enrollment?",
        options: ["$5,000 unsecured", "$7,500 unsecured", "$10,000 total", "$7,000 total"],
        answer: 0,
        explanation: "Arnold & Smith requires a minimum of $5,000 unsecured debt ($10,000 for exceptions).",
      },
      {
        q: "How many good-faith payments (GFPs) does A&S require before enrollment?",
        options: ["1 GFP", "2 GFPs", "3 GFPs", "6 GFPs"],
        answer: 2,
        explanation: "A&S requires 3 good-faith payments (full minimum payment). TD Avant specifically requires 9 GFPs.",
      },
      {
        q: "For A&S, what is the minimum per-account balance?",
        options: ["$100 min / $50 absolute min", "$500 min / $250 absolute min", "$250 min / $100 absolute min", "$1,000 min"],
        answer: 1,
        explanation: "A&S requires $500 minimum per account, with a $250 absolute minimum.",
      },
      {
        q: "What is the required settlement percentage for A&S enrollments?",
        options: ["45%+", "50%+", "55%+", "60%+"],
        answer: 2,
        explanation: "A&S requires 55%+ settlement. For AMEX/Discover/Payday/Happy Money/Medical/CU at 25-49%, set 60% terms; at 50-60%, set 65% terms.",
      },
      {
        q: "For A&S, are tribal lenders ever accepted?",
        options: ["Yes, from the approved list", "Yes, up to 20% of total debt", "No — under any circumstances", "Only with manager approval"],
        answer: 2,
        explanation: "No tribal lenders under any circumstances for Arnold & Smith.",
      },
      {
        q: "Is Apple Card (Goldman Sachs) acceptable for A&S?",
        options: ["No — Goldman Sachs is on the no-fly list", "Yes — Goldman Sachs credit card only is excluded; Apple Card IS accepted", "Yes — all Goldman Sachs products are accepted", "Only with an exception approval"],
        answer: 1,
        explanation: "For A&S: Goldman Sachs credit card only is on the no-fly list. Apple Card and Goldman Sachs Loans ARE accepted.",
      },
      {
        q: "What budget requirement does A&S enforce?",
        options: ["No budget requirement", "$250+ positive balance", "$100+ in Income Validation, no deficit", "$500+ positive balance"],
        answer: 2,
        explanation: "A&S requires $100+ in Income Validation with no budget deficit. Also: $250/mo min payment for debt >$7,500; $200/mo for $5k–$7.5k.",
      },
      {
        q: "For A&S, what is the maximum program term for $16k–$30k debt?",
        options: ["36 months", "42 months", "48 months", "54 months"],
        answer: 1,
        explanation: "A&S program terms: $5–15k=36mo, $16–30k=42mo, $31–50k=48mo, $50k+=54mo.",
      },
    ],
  },
  {
    id: "no-fly",
    title: "No-Fly Creditors",
    description: "Identify which creditors are on the no-fly list and why they're excluded.",
    icon: "🚫",
    color: "from-red-600/25 to-red-800/10 border-red-500/20",
    questions: [
      {
        q: "Is ACIMA accepted for Level Debt enrollment?",
        options: ["Yes — ACIMA is accepted", "No — ACIMA is on the no-fly list (rent-to-own)", "Only if under $2,000", "Only for Kuber clients"],
        answer: 1,
        explanation: "ACIMA is a rent-to-own creditor and is on the no-fly list for Level Debt, along with Acceptance Now, Koalafi, and Rent-A-Center.",
      },
      {
        q: "Which of these is NOT on the Level Debt no-fly list?",
        options: ["Military Star", "GoodLeap", "Mariner Finance (secured)", "Mariner Finance (unsecured)"],
        answer: 3,
        explanation: "Mariner Finance unsecured accounts ARE accepted for Level Debt. Only secured Mariner accounts are excluded. Military Star and GoodLeap are no-fly.",
      },
      {
        q: "Is Aqua Finance accepted for Arnold & Smith?",
        options: ["Yes — Aqua Finance is accepted", "No — it's on the A&S no-fly list (solar/windows/HVAC)", "Only if the client has a deficiency letter", "Only for home improvement accounts"],
        answer: 1,
        explanation: "Aqua Finance is on the no-fly list for both Level Debt and Arnold & Smith as a home improvement/solar finance company.",
      },
      {
        q: "Can you enroll a Goldman Sachs loan in Level Debt?",
        options: ["No — all Goldman Sachs products are excluded", "Yes — GS Loans and Apple Cards are accepted; only GS credit card is excluded", "Yes — Goldman Sachs is fully accepted", "Only with manager approval"],
        answer: 1,
        explanation: "For Level Debt: the Goldman Sachs credit card ONLY is no-fly. GS Loans and Apple Cards ARE accepted.",
      },
      {
        q: "Is BHG Financial (BHG Money) accepted for Level Debt?",
        options: ["Yes — it's a standard finance company", "No — BHG Financial is on the no-fly list", "Only if the balance is under $10,000", "Only for medical debt"],
        answer: 1,
        explanation: "BHG Financial / BHG Money is listed as a no-fly finance company for Level Debt.",
      },
      {
        q: "For Level Debt, are credit unions generally accepted?",
        options: [
          "Yes — all credit unions are accepted",
          "No — all credit unions are on the no-fly list",
          "It depends — some specific credit unions are no-fly, others are accepted",
          "Only federal credit unions are accepted",
        ],
        answer: 2,
        explanation: "Specific credit unions are no-fly for Level Debt (State Employee CU, EMPOWER FCU, Golden One CU, etc.), but credit unions not on the list may be accepted.",
      },
      {
        q: "Which of these home improvement lenders is on the Level Debt no-fly list?",
        options: ["Rocket Mortgage", "Service Finance (SVCFIN)", "LightStream", "Prosper"],
        answer: 1,
        explanation: "Service Finance (SVCFIN/SRVFINCO) is a no-fly home improvement/HVAC lender for Level Debt. It's also no-fly for A&S.",
      },
    ],
  },
  {
    id: "compliance",
    title: "Compliance & Verification",
    description: "CA rules, verbal auth, co-applicants, and enrollment compliance essentials.",
    icon: "✅",
    color: "from-amber-600/25 to-amber-800/10 border-amber-500/20",
    questions: [
      {
        q: "What is required for California clients under Level Debt?",
        options: [
          "Nothing extra — CA has same rules as other states",
          "Credit report within 30 days, 3-day rule, NO initial investment, co-applicant debts must be joint",
          "Credit report within 60 days and verbal auth",
          "Only the 3-day right-to-cancel rule",
        ],
        answer: 1,
        explanation: "CA Level Debt clients require: credit report within 30 days, 3-day right-to-cancel rule, no initial investment, and co-applicant debts must be joint debts.",
      },
      {
        q: "What is the Financial Education fee for Level Debt clients with over $20,000 in debt?",
        options: ["$49/mo initial, $29/mo ongoing", "$299 initial (not CA), $59/mo ongoing", "$299 initial (not CA), $49/mo ongoing", "$199 initial, $59/mo ongoing"],
        answer: 1,
        explanation: "Financial Education: $299 initial (not for CA clients), $49/mo for under $20k, $59/mo for over $20k.",
      },
      {
        q: "What is the minimum payment per account for Level Debt?",
        options: ["$100 minimum", "$200 minimum", "$1 if collections/charge-off; $200 otherwise", "No minimum per account"],
        answer: 2,
        explanation: "Level Debt requires $200 minimum per account, but $1 if the account is in collections or charged off. Each debt must have made at least 1 payment.",
      },
      {
        q: "For splits, what percentage of clients should be on bi-monthly/semi-monthly payments?",
        options: ["50%+", "60%+", "80%+", "All clients"],
        answer: 2,
        explanation: "Level Debt recommends that 80%+ of clients be on bi-monthly or semi-monthly payment schedules.",
      },
      {
        q: "When must co-applicants be present for Level Debt?",
        options: ["Never required", "Only if they have their own accounts enrolled", "On compliance calls", "Only during initial enrollment"],
        answer: 2,
        explanation: "Co-applicants must be present on compliance calls for Level Debt. Co-applicant debts for CA clients must be joint debts.",
      },
      {
        q: "At what deal size does Level Debt apply revenue sharing?",
        options: ["$50,000+", "$75,000+", "$100,000+", "$120,000+"],
        answer: 3,
        explanation: "Deals of $120,000 or more are revenue shared under Level Debt guidelines.",
      },
    ],
  },
];

interface Progress { [moduleId: string]: { score: number; total: number; completed: boolean } }

export default function Trainer() {
  const [progress, setProgress] = useState<Progress>(() => {
    try { return JSON.parse(localStorage.getItem("trainer-progress-v1") ?? "{}") as Progress; }
    catch { return {}; }
  });
  const [activeModule, setActiveModule] = useState<Module | null>(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  function saveProgress(moduleId: string, s: number, total: number) {
    const next = { ...progress, [moduleId]: { score: s, total, completed: s === total } };
    setProgress(next);
    localStorage.setItem("trainer-progress-v1", JSON.stringify(next));
  }

  function startModule(m: Module) {
    setActiveModule(m);
    setCurrentQ(0);
    setSelected(null);
    setAnswered(false);
    setScore(0);
    setDone(false);
  }

  function selectAnswer(i: number) {
    if (answered || !activeModule) return;
    setSelected(i);
    setAnswered(true);
    const correct = i === activeModule.questions[currentQ].answer;
    const newScore = score + (correct ? 1 : 0);
    if (currentQ === activeModule.questions.length - 1) {
      setScore(newScore);
      setDone(true);
      saveProgress(activeModule.id, newScore, activeModule.questions.length);
    } else {
      setScore(newScore);
    }
  }

  function next() {
    setCurrentQ(q => q + 1);
    setSelected(null);
    setAnswered(false);
  }

  const totalCompleted = Object.values(progress).filter(p => p.completed).length;
  const totalModules = MODULES.length;

  if (activeModule && !done) {
    const q = activeModule.questions[currentQ];
    return (
      <div className="min-h-screen bg-[#070e1a] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl">
          {/* Module header */}
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => setActiveModule(null)} className="text-white/30 hover:text-white/60 text-sm transition">
              ← Back to modules
            </button>
            <span className="text-xs text-white/30 font-semibold">
              {currentQ + 1} / {activeModule.questions.length} · Score: {score}
            </span>
          </div>

          {/* Progress bar */}
          <div className="w-full h-1.5 bg-white/8 rounded-full mb-8 overflow-hidden">
            <div className="h-full bg-sky-500 rounded-full transition-all duration-300"
              style={{ width: `${((currentQ) / activeModule.questions.length) * 100}%` }} />
          </div>

          {/* Question card */}
          <div className="bg-[#0d1b30] border border-white/10 rounded-2xl p-8">
            <p className="text-white text-lg font-semibold leading-relaxed mb-6">{q.q}</p>
            <div className="flex flex-col gap-3">
              {q.options.map((opt, i) => {
                let cls = "border-white/10 bg-white/4 text-white/70 hover:border-white/20 hover:bg-white/8";
                if (answered) {
                  if (i === q.answer) cls = "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
                  else if (i === selected && i !== q.answer) cls = "border-red-500/40 bg-red-500/10 text-red-300";
                  else cls = "border-white/5 bg-white/2 text-white/25";
                }
                return (
                  <button key={i} onClick={() => selectAnswer(i)} disabled={answered}
                    className={`text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-all ${cls}`}>
                    <span className="text-white/30 font-bold mr-2">{String.fromCharCode(65 + i)}.</span>
                    {opt}
                  </button>
                );
              })}
            </div>

            {answered && (
              <div className={`mt-5 p-4 rounded-xl border text-sm leading-relaxed
                ${selected === q.answer ? "bg-emerald-500/8 border-emerald-500/20 text-emerald-200/80" : "bg-red-500/8 border-red-500/20 text-red-200/80"}`}>
                <div className="flex items-start gap-2">
                  {selected === q.answer
                    ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    : <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                  <span>{q.explanation}</span>
                </div>
              </div>
            )}

            {answered && currentQ < activeModule.questions.length - 1 && (
              <button onClick={next}
                className="mt-4 w-full bg-sky-600 hover:bg-sky-500 text-white py-3 rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2">
                Next Question <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeModule && done) {
    const pct = Math.round((score / activeModule.questions.length) * 100);
    const passed = pct >= 75;
    return (
      <div className="min-h-screen bg-[#070e1a] flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <div className={`w-20 h-20 rounded-2xl mx-auto mb-6 flex items-center justify-center text-4xl
            ${passed ? "bg-emerald-500/15" : "bg-red-500/15"}`}>
            {passed ? "🎉" : "📚"}
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">
            {passed ? "Module Passed!" : "Keep Studying"}
          </h2>
          <p className="text-white/40 mb-6">
            You scored {score} out of {activeModule.questions.length} ({pct}%)
          </p>
          <div className="w-full h-3 bg-white/8 rounded-full mb-8 overflow-hidden">
            <div className={`h-full rounded-full transition-all ${passed ? "bg-emerald-500" : "bg-amber-500"}`}
              style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-col gap-3">
            <button onClick={() => startModule(activeModule)}
              className="flex items-center justify-center gap-2 bg-white/8 hover:bg-white/12 text-white py-3 rounded-xl text-sm font-semibold transition">
              <RotateCcw className="w-4 h-4" /> Retry Module
            </button>
            <button onClick={() => setActiveModule(null)}
              className="flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 text-white py-3 rounded-xl text-sm font-semibold transition">
              Back to Modules
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070e1a] pb-20">
      {/* Header */}
      <div className="border-b border-white/6 bg-gradient-to-br from-[#0d1b30] to-[#070e1a]">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <GraduationCap className="w-6 h-6 text-amber-400" />
                Agent Trainer
              </h1>
              <p className="text-white/40 text-sm mt-1">Master enrollment guidelines through interactive quizzes.</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 bg-white/5 border border-white/8 rounded-xl px-4 py-2.5">
                <Star className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-white">{totalCompleted}/{totalModules}</span>
                <span className="text-xs text-white/40">modules passed</span>
              </div>
              {totalCompleted === totalModules && totalModules > 0 && (
                <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-amber-300">All Complete!</span>
                </div>
              )}
            </div>
          </div>

          {/* Overall progress */}
          <div className="mt-6 w-full h-2 bg-white/8 rounded-full overflow-hidden">
            <div className="h-full bg-amber-500 rounded-full transition-all duration-500"
              style={{ width: `${(totalCompleted / totalModules) * 100}%` }} />
          </div>
        </div>
      </div>

      {/* Module grid */}
      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {MODULES.map(m => {
            const p = progress[m.id];
            const pct = p ? Math.round((p.score / p.total) * 100) : null;
            return (
              <button key={m.id} onClick={() => startModule(m)}
                className={`text-left bg-gradient-to-br ${m.color} border rounded-2xl p-6 hover:scale-[1.01] transition-all duration-200 hover:shadow-xl hover:shadow-black/30 focus:outline-none`}>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <span className="text-3xl">{m.icon}</span>
                  {p ? (
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border
                      ${p.completed ? "text-emerald-400 border-emerald-500/20 bg-emerald-500/10"
                        : "text-amber-400 border-amber-500/20 bg-amber-500/10"}`}>
                      {p.completed ? `✓ ${pct}%` : `${pct}% — retry`}
                    </span>
                  ) : (
                    <span className="text-xs text-white/25 border border-white/10 rounded-full px-2.5 py-1">
                      {m.questions.length} questions
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-white mb-1.5">{m.title}</h3>
                <p className="text-white/45 text-sm leading-relaxed mb-4">{m.description}</p>
                <div className="flex items-center gap-1.5 text-white/30 hover:text-white/60 transition">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="text-xs font-semibold">{p ? "Retake" : "Start"} Module</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
