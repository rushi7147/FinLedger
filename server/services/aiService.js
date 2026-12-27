const { prisma } = require('../config/prisma');
const env = require('../config/env');
const { formatINRPlain, paiseToRupees } = require('../utils/money');

/**
 * Gathers real financial metrics from SQLite for the authenticated user.
 * Never fabricates or hardcodes figures.
 */
async function buildUserFinancialContext(userId) {
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  const curStart = new Date(curYear, curMonth - 1, 1);
  const curEnd = new Date(curYear, curMonth, 0, 23, 59, 59, 999);

  const prevMonthDate = new Date(curYear, curMonth - 2, 1);
  const prevStart = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), 1);
  const prevEnd = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 0, 23, 59, 59, 999);

  const [curTx, prevTx, wallets, budgets, subscriptions] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: curStart, lte: curEnd },
      },
      include: { category: true, merchant: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        paymentStatus: { notIn: ['FAILED', 'CANCELLED'] },
        date: { gte: prevStart, lte: prevEnd },
      },
      include: { category: true },
    }),
    prisma.wallet.findMany({ where: { userId } }),
    prisma.budget.findMany({
      where: { userId, period: 'MONTHLY', month: curMonth, year: curYear },
      include: { category: true },
    }),
    prisma.subscription.findMany({ where: { userId, status: 'ACTIVE' } }),
  ]);

  const sumByType = (list, type) =>
    list.filter((t) => t.type === type).reduce((acc, t) => acc + t.amountPaise, 0);

  const curIncome = sumByType(curTx, 'INCOME');
  const curExpense = sumByType(curTx, 'EXPENSE');
  const curSavings = curIncome - curExpense;
  const prevIncome = sumByType(prevTx, 'INCOME');
  const prevExpense = sumByType(prevTx, 'EXPENSE');

  const categoryTotals = {};
  for (const t of curTx.filter((x) => x.type === 'EXPENSE')) {
    const name = t.category?.name || 'Others';
    categoryTotals[name] = (categoryTotals[name] || 0) + t.amountPaise;
  }

  const sortedCategories = Object.entries(categoryTotals)
    .map(([name, amountPaise]) => ({ name, amountPaise }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const totalBalancePaise = wallets.reduce((s, w) => s + w.currentBalancePaise, 0);

  const overallBudget = budgets.find((b) => !b.categoryId) || null;
  const budgetSummary = budgets.map((b) => {
    const spentPaise = b.categoryId
      ? curTx
          .filter((t) => t.type === 'EXPENSE' && t.categoryId === b.categoryId)
          .reduce((s, t) => s + t.amountPaise, 0)
      : curExpense;
    return {
      name: b.category ? b.category.name : 'Overall Monthly Budget',
      limitPaise: b.amountPaise,
      spentPaise,
      pct: b.amountPaise > 0 ? Math.round((spentPaise / b.amountPaise) * 100) : 0,
    };
  });

  const monthlySubTotalPaise = subscriptions.reduce((s, sub) => {
    if (sub.billingCycle === 'YEARLY') return s + Math.round(sub.amountPaise / 12);
    if (sub.billingCycle === 'QUARTERLY') return s + Math.round(sub.amountPaise / 3);
    if (sub.billingCycle === 'WEEKLY') return s + sub.amountPaise * 4;
    return s + sub.amountPaise;
  }, 0);

  return {
    periodLabel: now.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
    totalBalancePaise,
    curIncome,
    curExpense,
    curSavings,
    savingsRatePct: curIncome > 0 ? Math.round((curSavings / curIncome) * 100) : 0,
    prevIncome,
    prevExpense,
    sortedCategories,
    overallBudget,
    budgetSummary,
    monthlySubTotalPaise,
    transactionCount: curTx.length,
    walletCount: wallets.length,
  };
}

function generateDeterministicAnswer(question, ctx) {
  const q = question.toLowerCase();

  // Check if user wants to propose an action (requires confirmation!)
  const addMatch = q.match(/(?:add|log|record)\s+(?:an?\s+)?expense\s+(?:of\s+)?(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s+(?:for|on)\s+(.+)/i);
  if (addMatch) {
    const amountRupees = parseFloat(addMatch[1]);
    const desc = addMatch[2].trim();
    return {
      answer: `I have prepared an expense draft of ${formatINRPlain(Math.round(amountRupees * 100))} for "${desc}". Please review and confirm below before I save it to your records.`,
      proposedAction: {
        type: 'CREATE_EXPENSE',
        payload: {
          amountRupees,
          description: desc,
        },
      },
      dataUsed: { totalBalance: paiseToRupees(ctx.totalBalancePaise) },
    };
  }

  if (q.includes('spend') && (q.includes('this month') || q.includes('month') || q.includes('how much'))) {
    const top = ctx.sortedCategories[0];
    return {
      answer: `In ${ctx.periodLabel}, you spent **${formatINRPlain(ctx.curExpense)}** across ${ctx.transactionCount} recorded transaction(s).${
        top ? ` Your largest spending category is **${top.name}** at ${formatINRPlain(top.amountPaise)}.` : ''
      }`,
      dataUsed: { curExpensePaise: ctx.curExpense, topCategory: top || null },
    };
  }

  if (q.includes('biggest') || q.includes('top') || q.includes('highest') || q.includes('category')) {
    if (ctx.sortedCategories.length === 0) {
      return {
        answer: `You have no expense transactions recorded for ${ctx.periodLabel} yet.`,
        dataUsed: { sortedCategories: [] },
      };
    }
    const lines = ctx.sortedCategories
      .slice(0, 5)
      .map((c, idx) => `${idx + 1}. **${c.name}**: ${formatINRPlain(c.amountPaise)}`)
      .join('\n');
    return {
      answer: `Your top spending categories for ${ctx.periodLabel} are:\n${lines}`,
      dataUsed: { sortedCategories: ctx.sortedCategories.slice(0, 5) },
    };
  }

  if (q.includes('compare') || q.includes('last month')) {
    const diff = ctx.curExpense - ctx.prevExpense;
    const pct = ctx.prevExpense > 0 ? Math.round((diff / ctx.prevExpense) * 100) : null;
    const trend = diff > 0 ? 'higher' : diff < 0 ? 'lower' : 'the same';
    return {
      answer: `**Month-over-Month Comparison:**\n- This month (${ctx.periodLabel}) Expenses: **${formatINRPlain(ctx.curExpense)}**\n- Last month Expenses: **${formatINRPlain(ctx.prevExpense)}**\n- Difference: ${formatINRPlain(Math.abs(diff))} ${trend}${pct !== null ? ` (${pct > 0 ? '+' : ''}${pct}%)` : ''}.\n- Income this month: **${formatINRPlain(ctx.curIncome)}** vs **${formatINRPlain(ctx.prevIncome)}** last month.`,
      dataUsed: { curExpense: ctx.curExpense, prevExpense: ctx.prevExpense },
    };
  }

  if (q.includes('save') || q.includes('savings')) {
    return {
      answer: `In ${ctx.periodLabel}, your net savings are **${formatINRPlain(ctx.curSavings)}** (Income: ${formatINRPlain(ctx.curIncome)} minus Expenses: ${formatINRPlain(ctx.curExpense)}). Your savings rate is **${ctx.savingsRatePct}%**. Total balance across ${ctx.walletCount} wallet(s) is **${formatINRPlain(ctx.totalBalancePaise)}**.`,
      dataUsed: { curSavings: ctx.curSavings, savingsRatePct: ctx.savingsRatePct },
    };
  }

  if (q.includes('budget') || q.includes('exceed')) {
    if (ctx.budgetSummary.length === 0) {
      return {
        answer: `You haven't configured any monthly budgets for ${ctx.periodLabel} yet. You can set an overall or category budget on the Budgets page.`,
        dataUsed: { budgets: [] },
      };
    }
    const lines = ctx.budgetSummary
      .map((b) => `- **${b.name}**: ${formatINRPlain(b.spentPaise)} / ${formatINRPlain(b.limitPaise)} (${b.pct}%)${b.pct >= 100 ? ' — EXCEEDED' : ''}`)
      .join('\n');
    return {
      answer: `Here is your budget status for ${ctx.periodLabel}:\n${lines}`,
      dataUsed: { budgetSummary: ctx.budgetSummary },
    };
  }

  if (q.includes('reduce') || q.includes('cut') || q.includes('optimize') || q.includes('advice')) {
    const top2 = ctx.sortedCategories.slice(0, 2);
    const suggestions = [];
    if (top2.length > 0) {
      suggestions.push(`Focus on **${top2[0].name}** (${formatINRPlain(top2[0].amountPaise)}), your highest expense area this month.`);
    }
    if (top2.length > 1) {
      suggestions.push(`Review **${top2[1].name}** (${formatINRPlain(top2[1].amountPaise)}) as your second-largest spend.`);
    }
    if (ctx.monthlySubTotalPaise > 0) {
      suggestions.push(`Your active subscriptions total roughly **${formatINRPlain(ctx.monthlySubTotalPaise)}/month** — check for unused plans.`);
    }
    if (suggestions.length === 0) {
      suggestions.push('Add transactions for this month to unlock personalized category reduction insights.');
    }
    return {
      answer: `Based on your actual ${ctx.periodLabel} records:\n- ${suggestions.join('\n- ')}`,
      dataUsed: { topCategories: top2, monthlySubTotalPaise: ctx.monthlySubTotalPaise },
    };
  }

  // General summary fallback
  return {
    answer: `**${ctx.periodLabel} Financial Snapshot:**\n- Total Wallet Balance: **${formatINRPlain(ctx.totalBalancePaise)}**\n- Monthly Income: **${formatINRPlain(ctx.curIncome)}**\n- Monthly Expenses: **${formatINRPlain(ctx.curExpense)}**\n- Net Savings: **${formatINRPlain(ctx.curSavings)}** (${ctx.savingsRatePct}%)\n${
      ctx.sortedCategories[0] ? `- Top Category: **${ctx.sortedCategories[0].name}** (${formatINRPlain(ctx.sortedCategories[0].amountPaise)})` : ''
    }\n\nAsk me about your monthly spending, biggest categories, budget status, month-over-month comparison, or where to reduce expenses.`,
    dataUsed: {
      totalBalancePaise: ctx.totalBalancePaise,
      curIncome: ctx.curIncome,
      curExpense: ctx.curExpense,
    },
  };
}

async function askFinancialAssistant(userId, question) {
  const ctx = await buildUserFinancialContext(userId);
  const deterministic = generateDeterministicAnswer(question, ctx);

  // If user configured an external AI API key AND this isn't a structured draft action, optionally enhance wording while strictly grounding in `ctx`.
  if (env.aiApiKey && !deterministic.proposedAction) {
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.aiApiKey}`,
        },
        body: JSON.stringify({
          model: env.aiModel,
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content:
                'You are a concise, factual personal finance assistant. ONLY cite numbers present in the provided JSON financial snapshot. Never invent figures. Currency is INR.',
            },
            {
              role: 'user',
              content: `User Question: ${question}\n\nReal DB Financial Snapshot (values in paise unless marked, 100 paise = 1 INR):\n${JSON.stringify({
                period: ctx.periodLabel,
                totalBalanceINR: paiseToRupees(ctx.totalBalancePaise),
                monthlyIncomeINR: paiseToRupees(ctx.curIncome),
                monthlyExpensesINR: paiseToRupees(ctx.curExpense),
                monthlySavingsINR: paiseToRupees(ctx.curSavings),
                savingsRatePct: ctx.savingsRatePct,
                previousMonthExpensesINR: paiseToRupees(ctx.prevExpense),
                topCategoriesINR: ctx.sortedCategories.slice(0, 6).map((c) => ({ name: c.name, amountINR: paiseToRupees(c.amountPaise) })),
                budgetsINR: ctx.budgetSummary.map((b) => ({ name: b.name, spentINR: paiseToRupees(b.spentPaise), limitINR: paiseToRupees(b.limitPaise), pct: b.pct })),
                monthlySubscriptionsINR: paiseToRupees(ctx.monthlySubTotalPaise),
              })}`,
            },
          ],
        }),
      });
      if (response.ok) {
        const data = await response.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          return { answer: text, proposedAction: null, source: 'llm-grounded' };
        }
      }
    } catch {
      // Gracefully fall back to deterministic engine
    }
  }

  return { ...deterministic, source: 'deterministic-engine' };
}

module.exports = { askFinancialAssistant, buildUserFinancialContext };
