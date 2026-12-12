'use client';

import React from 'react';
import { ReceiptData, ReceiptCategory } from '@/types/receipt';
import {
  DollarSign,
  Receipt,
  AlertTriangle,
  Percent,
} from 'lucide-react';

interface KpiChartsProps {
  receipts: ReceiptData[];
  targetCurrency: string;
}

const CATEGORIES: ReceiptCategory[] = [
  'Meals',
  'Travel',
  'Lodging',
  'Software',
  'Office Supplies',
  'Other',
];

const CATEGORY_COLORS: Record<ReceiptCategory, string> = {
  Meals: 'bg-indigo-500',
  Travel: 'bg-sky-500',
  Lodging: 'bg-violet-500',
  Software: 'bg-emerald-500',
  'Office Supplies': 'bg-amber-500',
  Other: 'bg-slate-400',
};

function getWeekStart(dateStr: string | null): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return 'Undated';
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 = Sun, 1 = Mon...
  const diffToMon = (day + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - diffToMon);
  return dt.toISOString().slice(0, 10);
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export default function KpiCharts({
  receipts,
  targetCurrency,
}: KpiChartsProps) {
  const totalConvertedSpend = receipts.reduce(
    (sum, r) => sum + (r.convertedTotal ?? 0),
    0
  );

  const totalConvertedTax = receipts.reduce((sum, r) => {
    if (r.tax !== null && r.exchangeRate !== null) {
      return sum + r.tax * r.exchangeRate;
    }
    return sum;
  }, 0);

  const flaggedReceiptsCount = receipts.filter(
    (r) => r.flags.length > 0
  ).length;
  const totalFlagsCount = receipts.reduce(
    (sum, r) => sum + r.flags.length,
    0
  );

  // Spend by Category
  const categoryTotals = CATEGORIES.map((cat) => {
    const amount = receipts
      .filter((r) => r.category === cat)
      .reduce((sum, r) => sum + (r.convertedTotal ?? 0), 0);
    return { category: cat, amount };
  }).filter((c) => c.amount > 0);

  const maxCategoryAmount = Math.max(
    ...categoryTotals.map((c) => c.amount),
    1
  );

  // Spend by Week
  const weekMap = new Map<string, number>();
  for (const r of receipts) {
    const week = getWeekStart(r.date);
    weekMap.set(week, (weekMap.get(week) ?? 0) + (r.convertedTotal ?? 0));
  }
  const weekEntries = Array.from(weekMap.entries()).sort(([a], [b]) => {
    if (a === 'Undated') return 1;
    if (b === 'Undated') return -1;
    return a.localeCompare(b);
  });
  const maxWeekAmount = Math.max(...weekEntries.map(([, v]) => v), 1);

  return (
    <div className="space-y-4">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Converted Spend
            </span>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatMoney(totalConvertedSpend, targetCurrency)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Historical FX rates in {targetCurrency}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Receipt Count
            </span>
            <span className="rounded-lg bg-sky-50 p-2 text-sky-600">
              <Receipt className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {receipts.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {receipts.length - flaggedReceiptsCount} clean ·{' '}
            {flaggedReceiptsCount} needing review
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Flagged Issues
            </span>
            <span
              className={`rounded-lg p-2 ${
                totalFlagsCount > 0
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {totalFlagsCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Across {flaggedReceiptsCount} receipt
            {flaggedReceiptsCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Tax
            </span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {formatMoney(totalConvertedTax, targetCurrency)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Converted tax across batch
          </p>
        </div>
      </div>

      {/* Visual Bar Charts */}
      {receipts.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Spend by Category */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-800">
              Spend by Category ({targetCurrency})
            </h3>
            {categoryTotals.length === 0 ? (
              <p className="mt-4 text-xs text-slate-400">
                No converted totals available yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {categoryTotals.map(({ category, amount }) => {
                  const pct = Math.max(4, (amount / maxCategoryAmount) * 100);
                  return (
                    <div key={category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {category}
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatMoney(amount, targetCurrency)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${CATEGORY_COLORS[category]}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Spend by Week */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-800">
              Spend by Week ({targetCurrency})
            </h3>
            {weekEntries.length === 0 ? (
              <p className="mt-4 text-xs text-slate-400">
                No dated receipts yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {weekEntries.map(([week, amount]) => {
                  const pct = Math.max(4, (amount / maxWeekAmount) * 100);
                  return (
                    <div key={week} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">
                          {week === 'Undated' ? 'Undated' : `Week of ${week}`}
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatMoney(amount, targetCurrency)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-800 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
