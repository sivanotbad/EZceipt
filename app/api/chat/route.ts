import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { ReceiptData } from '@/types/receipt';

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          'GEMINI_API_KEY is not configured. Add it to .env.local and restart the server.',
      },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      question?: string;
      receipts?: ReceiptData[];
      targetCurrency?: string;
    };

    const question = body.question?.trim();
    const receipts = Array.isArray(body.receipts) ? body.receipts : [];
    const targetCurrency = body.targetCurrency || 'USD';

    if (!question) {
      return NextResponse.json(
        { error: 'Question is required.' },
        { status: 400 }
      );
    }

    if (receipts.length === 0) {
      return NextResponse.json({
        answer:
          'No receipts are currently loaded. Upload receipts or click "Load Sample Receipts" to ask questions about your spending.',
      });
    }

    const compactReceipts = receipts.map((r) => ({
      id: r.id,
      fileName: r.fileName,
      merchant: r.merchant,
      date: r.date,
      category: r.category,
      originalCurrency: r.currency,
      subtotal: r.subtotal,
      tax: r.tax,
      originalTotal: r.total,
      convertedTotal: r.convertedTotal,
      exchangeRate: r.exchangeRate,
      targetCurrency: r.targetCurrency,
      lineItems: r.lineItems,
      isUnreadable: r.isUnreadable,
      flags: r.flags,
      extractionNotes: r.extractionNotes,
    }));

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `You are EZceipt's grounded Spending Q&A assistant.
Answer the user's question using ONLY the provided receipt JSON data.
Rules:
1. Cite exact receipt IDs inline in square brackets like [R1] or [R2] whenever you reference a receipt, merchant, amount, or flag.
2. Never invent numbers, dates, merchants, or receipts that are not in the data.
3. Use convertedTotal (in ${targetCurrency}) when summing or comparing amounts across currencies, and mention if any receipt has a null convertedTotal or is flagged.
4. Keep your answer concise, clear, and well-structured.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Target Currency: ${targetCurrency}\n\nReceipts JSON:\n${JSON.stringify(
                compactReceipts,
                null,
                2
              )}\n\nUser Question: ${question}`,
            },
          ],
        },
      ],
      config: {
        systemInstruction,
        temperature: 0.1,
      },
    });

    const answer = response.text?.trim() || 'No response generated.';
    return NextResponse.json({ answer });
  } catch (err) {
    console.error('chat error:', err);
    const message =
      err instanceof Error ? err.message : 'Failed to answer question.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
