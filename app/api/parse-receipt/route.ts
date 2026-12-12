import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, Schema } from '@google/genai';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const confidenceSchema: Schema = {
  type: Type.STRING,
  enum: ['high', 'medium', 'low'],
};

const receiptSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    merchant: { type: Type.STRING, nullable: true },
    date: {
      type: Type.STRING,
      nullable: true,
      description: 'Receipt date normalized to YYYY-MM-DD, or null if illegible/missing.',
    },
    currency: {
      type: Type.STRING,
      nullable: true,
      description: '3-letter ISO 4217 currency code (e.g. USD, EUR, JPY, GBP), or null if unknown.',
    },
    subtotal: { type: Type.NUMBER, nullable: true },
    tax: { type: Type.NUMBER, nullable: true },
    total: { type: Type.NUMBER, nullable: true },
    category: {
      type: Type.STRING,
      enum: [
        'Meals',
        'Travel',
        'Lodging',
        'Software',
        'Office Supplies',
        'Other',
      ],
    },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          amount: { type: Type.NUMBER },
        },
        required: ['description', 'amount'],
      },
    },
    isUnreadable: {
      type: Type.BOOLEAN,
      description: 'True if the receipt is blurry, cropped, or damaged such that key values cannot be read reliably.',
    },
    extractionNotes: {
      type: Type.STRING,
      description: 'Brief note on language, legibility issues, or anything notable.',
    },
    confidence: {
      type: Type.OBJECT,
      properties: {
        merchant: confidenceSchema,
        date: confidenceSchema,
        currency: confidenceSchema,
        subtotal: confidenceSchema,
        tax: confidenceSchema,
        total: confidenceSchema,
      },
      required: ['merchant', 'date', 'currency', 'subtotal', 'tax', 'total'],
    },
  },
  required: [
    'merchant',
    'date',
    'currency',
    'subtotal',
    'tax',
    'total',
    'category',
    'lineItems',
    'isUnreadable',
    'extractionNotes',
    'confidence',
  ],
};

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
    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Missing receipt file in form data.' },
        { status: 400 }
      );
    }

    const mimeType = file.type || 'image/png';
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error: `Unsupported file type "${mimeType}". Allowed: JPG, PNG, WEBP, PDF.`,
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `You are EZceipt's strict receipt extraction engine.
Extract structured expense data from the attached multilingual receipt image or PDF.

CRITICAL RULES:
1. NEVER invent, guess, or hallucinate numbers or text. If a field is blurry, cropped, cut off, or missing, return null for that field and set its confidence to "low".
2. If the receipt as a whole is blurry, low-contrast, cropped, or damaged so key totals/dates cannot be read reliably, set isUnreadable to true.
3. Normalize dates to YYYY-MM-DD (e.g., 18/11/2026 or 2026年11月20日 -> 2026-11-20). If the date is illegible or missing, return null.
4. Normalize currency to a 3-letter ISO code (e.g., € -> EUR, ¥ -> JPY, $ -> USD when US/unspecified, £ -> GBP). If uncertain, set confidence to "medium" or "low", or null if completely unknown.
5. Extract subtotal, tax, and total exactly as printed on the receipt. Do NOT "fix" math errors on the receipt—report the exact printed numbers so our deterministic validator can catch math mismatches.
6. For lineItems, extract each item's description and numeric amount. If an item is in a non-English language, include the original name and English translation in parentheses when helpful (e.g., "Vin Rouge (Red Wine)").
7. Set confidence ("high", "medium", or "low") honestly for each field.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: receiptSchema,
        temperature: 0,
      },
    });

    const text = response.text;
    if (!text) {
      return NextResponse.json(
        { error: 'Empty response from Gemini.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(text);
    return NextResponse.json(parsed);
  } catch (err) {
    console.error('parse-receipt error:', err);
    const message =
      err instanceof Error ? err.message : 'Failed to parse receipt.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
