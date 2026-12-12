export type ReceiptCategory =
  | 'Meals'
  | 'Travel'
  | 'Lodging'
  | 'Software'
  | 'Office Supplies'
  | 'Other';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type ReceiptFlagType =
  | 'duplicate'
  | 'unreadable'
  | 'missing_fields'
  | 'math_mismatch'
  | 'policy_violation';

export interface ReceiptFlag {
  type: ReceiptFlagType;
  message: string;
}

export interface LineItem {
  description: string;
  amount: number;
}

export interface FieldConfidence {
  merchant: ConfidenceLevel;
  date: ConfidenceLevel;
  currency: ConfidenceLevel;
  subtotal: ConfidenceLevel;
  tax: ConfidenceLevel;
  total: ConfidenceLevel;
}

export interface ReceiptData {
  id: string; // R1, R2, ...
  fileName: string;
  filePreviewUrl: string;
  fileHash: string;
  merchant: string | null;
  date: string | null; // YYYY-MM-DD
  currency: string | null; // 3-letter ISO
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  category: ReceiptCategory;
  lineItems: LineItem[];
  isUnreadable: boolean;
  extractionNotes: string;
  confidence: FieldConfidence;
  convertedTotal: number | null;
  exchangeRate: number | null;
  targetCurrency: string;
  flags: ReceiptFlag[];
}

export interface SpendingPolicy {
  maxMealAmount: number;
  blockedKeywords: string[];
}

export interface ExtractedReceiptPayload {
  merchant: string | null;
  date: string | null;
  currency: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  category: ReceiptCategory;
  lineItems: LineItem[];
  isUnreadable: boolean;
  extractionNotes: string;
  confidence: FieldConfidence;
}
