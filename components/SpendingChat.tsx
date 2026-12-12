'use client';

import React, { useState } from 'react';
import { ReceiptData } from '@/types/receipt';
import { MessageSquare, Send, Sparkles, X } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface SpendingChatProps {
  receipts: ReceiptData[];
  targetCurrency: string;
  onSelectReceipt: (receiptId: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

const STARTER_PROMPTS = [
  'Spend by category?',
  'Which receipts have flags?',
  'Highest expense?',
];

export default function SpendingChat({
  receipts,
  targetCurrency,
  onSelectReceipt,
  isOpen,
  onClose,
}: SpendingChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          receipts,
          targetCurrency,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: data.error || 'Failed to get a response.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: data.answer || '' },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Network error while contacting EZceipt Q&A.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const renderCitedText = (text: string) => {
    const parts = text.split(/(\[R\d+\])/g);
    return parts.map((part, idx) => {
      const match = part.match(/^\[(R\d+)\]$/);
      if (match) {
        const id = match[1];
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectReceipt(id)}
            className="mx-0.5 inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-600 hover:text-white"
            title={`Jump to ${id}`}
          >
            {id}
          </button>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <aside
      className={`${
        isOpen ? 'flex' : 'hidden xl:flex'
      } fixed inset-y-0 right-0 z-40 w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-xl xl:static xl:z-auto xl:h-[calc(100vh-8rem)] xl:rounded-xl xl:border xl:shadow-xs`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Grounded Spending Q&amp;A
            </h2>
            <p className="text-[11px] text-slate-500">
              Cites exact receipts like [R1]
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 xl:hidden"
          aria-label="Close chat drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Starter Chips */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => askQuestion(prompt)}
            disabled={loading}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
            <MessageSquare className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-xs font-medium text-slate-500">
              Ask anything about your uploaded receipts
            </p>
            <p className="mt-1 text-[11px]">
              Answers are strictly grounded in your batch with clickable [R#]
              citations.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {msg.role === 'assistant'
                  ? renderCitedText(msg.content)
                  : msg.content}
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-500">
              Analyzing receipts…
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="flex items-center gap-2 border-t border-slate-200 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about spend, flags, taxes…"
          className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center justify-center rounded-lg bg-indigo-600 p-2 text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
          aria-label="Send question"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
