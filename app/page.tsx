'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExtractedReceiptPayload,
  ReceiptData,
  SpendingPolicy,
} from '@/types/receipt';
import { convertCurrency } from '@/lib/fx';
import { DEFAULT_POLICY, validateReceipts } from '@/lib/validator';
import { exportToCSV, exportToPDF } from '@/lib/exporter';
import KpiCharts from '@/components/KpiCharts';
import ReceiptCard from '@/components/ReceiptCard';
import SpendingChat from '@/components/SpendingChat';
import {
  Download,
  FileSpreadsheet,
  Loader2,
  MessageSquare,
  Receipt as ReceiptIcon,
  Settings2,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';

const TARGET_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD'];

const SAMPLE_FILES = [
  '/samples/01_bistro_paris_eur.png',
  '/samples/02_tokyo_shinkansen_jpy.png',
  '/samples/03_blurry_damaged_receipt.png',
  '/samples/04_bistro_paris_duplicate.png',
  '/samples/05_hardware_math_error.png',
];

async function computeSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function HomePage() {
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [targetCurrency, setTargetCurrency] = useState<string>('USD');
  const [policy, setPolicy] = useState<SpendingPolicy>(DEFAULT_POLICY);
  const [keywordsInput, setKeywordsInput] = useState<string>(
    DEFAULT_POLICY.blockedKeywords.join(', ')
  );
  const [showPolicy, setShowPolicy] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [zoomedFile, setZoomedFile] = useState<{
    url: string;
    name: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nextIndexRef = useRef<number>(1);

  const processFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setErrorBanner(null);

      const newReceipts: ReceiptData[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProcessingStatus(
          `Analyzing receipt ${i + 1} of ${files.length}: ${file.name}…`
        );

        try {
          const [fileHash, previewUrl] = await Promise.all([
            computeSha256(file),
            Promise.resolve(URL.createObjectURL(file)),
          ]);

          const formData = new FormData();
          formData.append('file', file);

          const res = await fetch('/api/parse-receipt', {
            method: 'POST',
            body: formData,
          });

          const payload = (await res.json()) as ExtractedReceiptPayload & {
            error?: string;
          };

          if (!res.ok) {
            throw new Error(payload.error || `Failed to parse ${file.name}`);
          }

          const fx = await convertCurrency(
            payload.total,
            payload.currency,
            targetCurrency,
            payload.date
          );

          const id = `R${nextIndexRef.current++}`;
          newReceipts.push({
            id,
            fileName: file.name,
            filePreviewUrl: previewUrl,
            fileHash,
            merchant: payload.merchant,
            date: payload.date,
            currency: payload.currency,
            subtotal: payload.subtotal,
            tax: payload.tax,
            total: payload.total,
            category: payload.category,
            lineItems: payload.lineItems || [],
            isUnreadable: Boolean(payload.isUnreadable),
            extractionNotes: payload.extractionNotes || '',
            confidence: payload.confidence,
            convertedTotal: fx.convertedTotal,
            exchangeRate: fx.exchangeRate,
            targetCurrency,
            flags: [],
          });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : `Error parsing ${file.name}`;
          setErrorBanner(msg);
        }
      }

      if (newReceipts.length > 0) {
        setReceipts((prev) =>
          validateReceipts([...prev, ...newReceipts], policy)
        );
      }

      setProcessingStatus(null);
    },
    [policy, targetCurrency]
  );

  const handleLoadSamples = async () => {
    setErrorBanner(null);
    setProcessingStatus('Loading sample receipts…');
    try {
      const files = await Promise.all(
        SAMPLE_FILES.map(async (path) => {
          const res = await fetch(path);
          if (!res.ok) throw new Error(`Failed to fetch ${path}`);
          const blob = await res.blob();
          const name = path.split('/').pop() || 'sample.png';
          return new File([blob], name, { type: 'image/png' });
        })
      );
      await processFiles(files);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to load sample receipts.'
      );
      setProcessingStatus(null);
    }
  };

  const handleCurrencyChange = async (newCurrency: string) => {
    setTargetCurrency(newCurrency);
    if (receipts.length === 0) return;

    setProcessingStatus(`Converting batch to ${newCurrency}…`);
    const updated = await Promise.all(
      receipts.map(async (r) => {
        const fx = await convertCurrency(
          r.total,
          r.currency,
          newCurrency,
          r.date
        );
        return {
          ...r,
          convertedTotal: fx.convertedTotal,
          exchangeRate: fx.exchangeRate,
          targetCurrency: newCurrency,
        };
      })
    );
    setReceipts(validateReceipts(updated, policy));
    setProcessingStatus(null);
  };

  const handleUpdateField = async (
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
  ) => {
    const target = receipts.find((r) => r.id === id);
    if (!target) return;

    const updatedReceipt: ReceiptData = {
      ...target,
      [field]: value,
      confidence: { ...target.confidence },
    };

    if (
      field === 'merchant' ||
      field === 'date' ||
      field === 'currency' ||
      field === 'subtotal' ||
      field === 'tax' ||
      field === 'total'
    ) {
      updatedReceipt.confidence[field] = 'high';
    }

    if (field === 'total' || field === 'currency' || field === 'date') {
      const fx = await convertCurrency(
        updatedReceipt.total,
        updatedReceipt.currency,
        targetCurrency,
        updatedReceipt.date
      );
      updatedReceipt.convertedTotal = fx.convertedTotal;
      updatedReceipt.exchangeRate = fx.exchangeRate;
      updatedReceipt.targetCurrency = targetCurrency;
    }

    setReceipts((prev) =>
      validateReceipts(
        prev.map((r) => (r.id === id ? updatedReceipt : r)),
        policy
      )
    );
  };

  const handleDeleteReceipt = (id: string) => {
    setReceipts((prev) =>
      validateReceipts(
        prev.filter((r) => r.id !== id),
        policy
      )
    );
  };

  const handlePolicyUpdate = (nextPolicy: SpendingPolicy) => {
    setPolicy(nextPolicy);
    setReceipts((prev) => validateReceipts(prev, nextPolicy));
  };

  const handleSelectReceipt = (receiptId: string) => {
    const el = document.getElementById(`receipt-${receiptId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(receiptId);
    }
  };

  useEffect(() => {
    if (!highlightedId) return;
    const timer = setTimeout(() => setHighlightedId(null), 2400);
    return () => clearTimeout(timer);
  }, [highlightedId]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <ReceiptIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                EZceipt
              </h1>
              <p className="text-xs text-slate-500">
                Multilingual Receipt &amp; Expense Agent
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Target Currency Selector */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <span className="text-xs font-medium text-slate-500">
                Target:
              </span>
              <select
                value={targetCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                aria-label="Target Currency"
                className="bg-transparent font-mono text-xs font-bold text-slate-900 focus:outline-none"
              >
                {TARGET_CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>

            {/* Policy Rules Toggle */}
            <button
              type="button"
              onClick={() => setShowPolicy((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                showPolicy
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Policy Rules
            </button>

            {/* Export Buttons */}
            <button
              type="button"
              disabled={receipts.length === 0}
              onClick={() => exportToCSV(receipts, targetCurrency)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={receipts.length === 0}
              onClick={() => exportToPDF(receipts, targetCurrency)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF
            </button>

            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 xl:hidden"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Q&amp;A
            </button>
          </div>
        </div>

        {/* Collapsible Spending Policy Panel */}
        {showPolicy && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-end gap-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Max Meal Limit ({targetCurrency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={policy.maxMealAmount}
                  onChange={(e) =>
                    handlePolicyUpdate({
                      ...policy,
                      maxMealAmount: Number(e.target.value) || 0,
                    })
                  }
                  className="w-36 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="min-w-[260px] flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Restricted Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={keywordsInput}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setKeywordsInput(raw);
                    handlePolicyUpdate({
                      ...policy,
                      blockedKeywords: raw
                        .split(',')
                        .map((k) => k.trim())
                        .filter(Boolean),
                    });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content + Chat Drawer */}
      <main className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        <div className="min-w-0 flex-1 space-y-6">
          {/* Error Banner */}
          {errorBanner && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="rounded p-1 hover:bg-rose-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Batch Upload + Sample Demo Bar */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = Array.from(e.dataTransfer.files);
              processFiles(dropped);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/50'
                : 'border-slate-300 bg-white'
            }`}
          >
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  {processingStatus ? (
                    <Loader2 className="h-6 w-6 animate-spin" />
                  ) : (
                    <UploadCloud className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {processingStatus
                      ? processingStatus
                      : 'Drop multilingual receipts here'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Supports JPG, PNG, WEBP, and PDF · Automatic SHA-256
                    deduplication &amp; Frankfurter historical FX
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    processFiles(selected);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={Boolean(processingStatus)}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Browse Files
                </button>
                <button
                  type="button"
                  disabled={Boolean(processingStatus)}
                  onClick={handleLoadSamples}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Load Sample Receipts
                </button>
              </div>
            </div>
          </div>

          {/* KPI Summary & Charts */}
          <KpiCharts receipts={receipts} targetCurrency={targetCurrency} />

          {/* Receipt Cards List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">
                Extracted Receipts ({receipts.length})
              </h2>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> High
                  confidence
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" /> Medium
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Low
                </span>
              </div>
            </div>

            {receipts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-600">
                  No receipts uploaded yet.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Drag and drop receipts above or click &ldquo;Load Sample
                  Receipts&rdquo; to test all 5 multilingual &amp; edge-case
                  scenarios.
                </p>
              </div>
            ) : (
              receipts.map((receipt) => (
                <ReceiptCard
                  key={receipt.id}
                  receipt={receipt}
                  isHighlighted={highlightedId === receipt.id}
                  onUpdateField={handleUpdateField}
                  onDelete={handleDeleteReceipt}
                  onZoom={(url, name) => setZoomedFile({ url, name })}
                />
              ))
            )}
          </div>
        </div>

        {/* Grounded Spending Q&A Drawer */}
        <SpendingChat
          receipts={receipts}
          targetCurrency={targetCurrency}
          onSelectReceipt={handleSelectReceipt}
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
        />
      </main>

      {/* Receipt Zoom Modal */}
      {zoomedFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setZoomedFile(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-700">
                {zoomedFile.name}
              </span>
              <button
                type="button"
                onClick={() => setZoomedFile(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {zoomedFile.name.toLowerCase().endsWith('.pdf') ? (
              <iframe
                src={zoomedFile.url}
                title={zoomedFile.name}
                className="h-[75vh] w-[70vw] rounded-lg border border-slate-200"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={zoomedFile.url}
                alt={zoomedFile.name}
                className="max-h-[80vh] w-auto rounded-lg object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
