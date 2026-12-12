'use client';

import React, { useState } from 'react';
import {
  ConfidenceLevel,
  ReceiptCategory,
  ReceiptData,
  ReceiptFlagType,
} from '@/types/receipt';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Trash2,
  ZoomIn,
} from 'lucide-react';

interface ReceiptCardProps {
  receipt: ReceiptData;
  isHighlighted: boolean;
  onUpdateField: (
    id: string,
    field:
      | 'merchant'
      | 'date'
      | 'currency'
      | 'subtotal'
      | 'tax'
      | 'total'
      | 'category'
      | 'isUnreadable',
    value: string | number | boolean | null
  ) => void;
  onDelete: (id: string) => void;
  onZoom: (url: string, fileName: string) => void;
}

const CATEGORIES: ReceiptCategory[] = [
  'Meals',
  'Travel',
  'Lodging',
  'Software',
  'Office Supplies',
  'Other',
];

const CONFIDENCE_INPUT_STYLES: Record<ConfidenceLevel, string> = {
  high: 'border-emerald-300 bg-emerald-50/30 focus:border-emerald-500 focus:ring-emerald-200',
  medium:
    'border-amber-300 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-200',
  low: 'border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:ring-rose-200',
};

const CONFIDENCE_DOT: Record<ConfidenceLevel, string> = {
  high: 'bg-emerald-500',
  medium: 'bg-amber-500',
  low: 'bg-rose-500',
};

const FLAG_STYLES: Record<ReceiptFlagType, string> = {
  duplicate: 'border-amber-200 bg-amber-50 text-amber-900',
  unreadable: 'border-rose-200 bg-rose-50 text-rose-900',
  missing_fields: 'border-rose-200 bg-rose-50 text-rose-900',
  math_mismatch: 'border-orange-200 bg-orange-50 text-orange-900',
  policy_violation: 'border-purple-200 bg-purple-50 text-purple-900',
};

const FLAG_LABELS: Record<ReceiptFlagType, string> = {
  duplicate: 'Duplicate',
  unreadable: 'Unreadable',
  missing_fields: 'Missing Fields',
  math_mismatch: 'Math Mismatch',
  policy_violation: 'Policy Violation',
};

export default function ReceiptCard({
  receipt,
  isHighlighted,
  onUpdateField,
  onDelete,
  onZoom,
}: ReceiptCardProps) {
  const [showItems, setShowItems] = useState(false);

  const isPdf = receipt.fileName.toLowerCase().endsWith('.pdf');

  const handleNumberChange = (
    field: 'subtotal' | 'tax' | 'total',
    raw: string
  ) => {
    if (raw.trim() === '') {
      onUpdateField(receipt.id, field, null);
      return;
    }
    const num = Number(raw);
    if (!Number.isNaN(num)) {
      onUpdateField(receipt.id, field, num);
    }
  };

  return (
    <div
      id={`receipt-${receipt.id}`}
      className={`rounded-xl border bg-white p-4 shadow-xs transition-all duration-300 ${
        isHighlighted
          ? 'border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-50/20'
          : receipt.flags.length > 0
          ? 'border-rose-200'
          : 'border-slate-200'
      }`}
    >
      <div className="flex flex-col gap-4 md:flex-row">
        {/* Left: Receipt Preview */}
        <div className="w-full shrink-0 md:w-44">
          <button
            type="button"
            onClick={() => onZoom(receipt.filePreviewUrl, receipt.fileName)}
            className="group relative flex h-52 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
            title="Click to zoom receipt"
          >
            {isPdf ? (
              <div className="flex flex-col items-center gap-2 p-3 text-slate-600">
                <FileText className="h-10 w-10 text-indigo-500" />
                <span className="max-w-full truncate text-xs font-medium">
                  {receipt.fileName}
                </span>
                <span className="rounded bg-white px-2 py-0.5 text-[11px] text-slate-500 shadow-xs">
                  PDF Document
                </span>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={receipt.filePreviewUrl}
                alt={receipt.fileName}
                className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
              />
            )}
            <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              <ZoomIn className="h-3 w-3" /> Zoom
            </span>
          </button>
          <p className="mt-1.5 truncate text-center text-[11px] text-slate-500">
            {receipt.fileName}
          </p>
        </div>

        {/* Right: Editable Fields & Flags */}
        <div className="flex-1 space-y-3">
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                {receipt.id}
              </span>
              <select
                value={receipt.category}
                onChange={(e) =>
                  onUpdateField(
                    receipt.id,
                    'category',
                    e.target.value as ReceiptCategory
                  )
                }
                aria-label={`Category for ${receipt.id}`}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {receipt.flags.length === 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Verified
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="font-mono text-sm font-bold text-slate-900">
                  {receipt.convertedTotal !== null
                    ? `${receipt.convertedTotal.toFixed(2)} ${
                        receipt.targetCurrency
                      }`
                    : `— ${receipt.targetCurrency}`}
                </div>
                {receipt.exchangeRate !== null && receipt.currency && (
                  <div className="font-mono text-[11px] text-slate-500">
                    1 {receipt.currency} = {receipt.exchangeRate.toFixed(4)}{' '}
                    {receipt.targetCurrency}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDelete(receipt.id)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="Remove receipt"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Active Flags */}
          {receipt.flags.length > 0 && (
            <div className="space-y-1.5">
              {receipt.flags.map((flag, idx) => (
                <div
                  key={`${flag.type}-${idx}`}
                  className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    FLAG_STYLES[flag.type]
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div>
                      <span className="font-semibold">
                        {FLAG_LABELS[flag.type]}:{' '}
                      </span>
                      <span>{flag.message}</span>
                    </div>
                  </div>
                  {flag.type === 'unreadable' && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateField(receipt.id, 'isUnreadable', false)
                      }
                      className="shrink-0 rounded bg-white/80 px-2 py-0.5 text-[11px] font-medium text-rose-800 shadow-xs hover:bg-white"
                    >
                      Mark Legible
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Editable Inputs Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Merchant */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Merchant</span>
                <span className="flex items-center gap-1 capitalize text-slate-400">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      CONFIDENCE_DOT[receipt.confidence.merchant]
                    }`}
                  />
                  {receipt.confidence.merchant}
                </span>
              </label>
              <input
                type="text"
                value={receipt.merchant ?? ''}
                placeholder="Missing merchant"
                onChange={(e) =>
                  onUpdateField(
                    receipt.id,
                    'merchant',
                    e.target.value === '' ? null : e.target.value
                  )
                }
                className={`w-full rounded-lg border px-2.5 py-1.5 text-sm text-slate-900 focus:ring-2 focus:outline-none ${
                  CONFIDENCE_INPUT_STYLES[receipt.confidence.merchant]
                }`}
              />
            </div>

            {/* Date */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Date (YYYY-MM-DD)</span>
                <span className="flex items-center gap-1 capitalize text-slate-400">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      CONFIDENCE_DOT[receipt.confidence.date]
                    }`}
                  />
                  {receipt.confidence.date}
                </span>
              </label>
              <input
                type="text"
                value={receipt.date ?? ''}
                placeholder="YYYY-MM-DD"
                onChange={(e) =>
                  onUpdateField(
                    receipt.id,
                    'date',
                    e.target.value === '' ? null : e.target.value
                  )
                }
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-sm text-slate-900 focus:ring-2 focus:outline-none ${
                  CONFIDENCE_INPUT_STYLES[receipt.confidence.date]
                }`}
              />
            </div>

            {/* Currency */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Currency (ISO)</span>
                <span className="flex items-center gap-1 capitalize text-slate-400">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      CONFIDENCE_DOT[receipt.confidence.currency]
                    }`}
                  />
                  {receipt.confidence.currency}
                </span>
              </label>
              <input
                type="text"
                maxLength={3}
                value={receipt.currency ?? ''}
                placeholder="USD"
                onChange={(e) =>
                  onUpdateField(
                    receipt.id,
                    'currency',
                    e.target.value === ''
                      ? null
                      : e.target.value.toUpperCase()
                  )
                }
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-sm uppercase text-slate-900 focus:ring-2 focus:outline-none ${
                  CONFIDENCE_INPUT_STYLES[receipt.confidence.currency]
                }`}
              />
            </div>

            {/* Subtotal */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Subtotal</span>
                <span className="flex items-center gap-1 capitalize text-slate-400">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      CONFIDENCE_DOT[receipt.confidence.subtotal]
                    }`}
                  />
                  {receipt.confidence.subtotal}
                </span>
              </label>
              <input
                type="number"
                step="0.01"
                value={receipt.subtotal ?? ''}
                placeholder="0.00"
                onChange={(e) => handleNumberChange('subtotal', e.target.value)}
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-sm text-slate-900 focus:ring-2 focus:outline-none ${
                  CONFIDENCE_INPUT_STYLES[receipt.confidence.subtotal]
                }`}
              />
            </div>

            {/* Tax */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Tax</span>
                <span className="flex items-center gap-1 capitalize text-slate-400">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      CONFIDENCE_DOT[receipt.confidence.tax]
                    }`}
                  />
                  {receipt.confidence.tax}
                </span>
              </label>
              <input
                type="number"
                step="0.01"
                value={receipt.tax ?? ''}
                placeholder="0.00"
                onChange={(e) => handleNumberChange('tax', e.target.value)}
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-sm text-slate-900 focus:ring-2 focus:outline-none ${
                  CONFIDENCE_INPUT_STYLES[receipt.confidence.tax]
                }`}
              />
            </div>

            {/* Total */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Total</span>
                <span className="flex items-center gap-1 capitalize text-slate-400">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      CONFIDENCE_DOT[receipt.confidence.total]
                    }`}
                  />
                  {receipt.confidence.total}
                </span>
              </label>
              <input
                type="number"
                step="0.01"
                value={receipt.total ?? ''}
                placeholder="0.00"
                onChange={(e) => handleNumberChange('total', e.target.value)}
                className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 focus:ring-2 focus:outline-none ${
                  CONFIDENCE_INPUT_STYLES[receipt.confidence.total]
                }`}
              />
            </div>
          </div>

          {/* Notes & Line Items Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
            <span className="truncate max-w-md" title={receipt.extractionNotes}>
              {receipt.extractionNotes}
            </span>
            {receipt.lineItems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowItems((s) => !s)}
                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700"
              >
                {showItems ? (
                  <>
                    Hide {receipt.lineItems.length} items{' '}
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Show {receipt.lineItems.length} items{' '}
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            )}
          </div>

          {showItems && receipt.lineItems.length > 0 && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
              <ul className="divide-y divide-slate-200/70">
                {receipt.lineItems.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between py-1 text-slate-700"
                  >
                    <span>{item.description}</span>
                    <span className="font-mono font-medium">
                      {item.amount.toFixed(2)} {receipt.currency ?? ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
