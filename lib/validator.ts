import { ReceiptData, ReceiptFlag, SpendingPolicy } from '@/types/receipt';

export const DEFAULT_POLICY: SpendingPolicy = {
  maxMealAmount: 75,
  blockedKeywords: ['alcohol', 'wine', 'beer', 'cocktail'],
};

function normalizeText(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function validateReceipts(
  receipts: ReceiptData[],
  policy: SpendingPolicy
): ReceiptData[] {
  const seenHashes = new Map<string, string>();
  const seenSignatures = new Map<string, string>();

  const normalizedKeywords = policy.blockedKeywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  return receipts.map((receipt) => {
    const flags: ReceiptFlag[] = [];

    // 1. Unreadable check
    if (receipt.isUnreadable) {
      flags.push({
        type: 'unreadable',
        message:
          'Receipt image is blurry, cropped, or damaged. Please verify fields manually.',
      });
    }

    // 2. Missing required fields check
    const missing: string[] = [];
    if (!receipt.merchant || receipt.merchant.trim() === '') missing.push('merchant');
    if (!receipt.date || receipt.date.trim() === '') missing.push('date');
    if (!receipt.currency || receipt.currency.trim() === '') missing.push('currency');
    if (receipt.total === null || !Number.isFinite(receipt.total)) missing.push('total');

    if (missing.length > 0) {
      flags.push({
        type: 'missing_fields',
        message: `Missing required field(s): ${missing.join(', ')}.`,
      });
    }

    // 3. Math mismatch check
    if (
      receipt.subtotal !== null &&
      receipt.tax !== null &&
      receipt.total !== null &&
      Number.isFinite(receipt.subtotal) &&
      Number.isFinite(receipt.tax) &&
      Number.isFinite(receipt.total)
    ) {
      const expectedTotal = receipt.subtotal + receipt.tax;
      const diff = Math.abs(expectedTotal - receipt.total);
      if (diff > 0.05) {
        flags.push({
          type: 'math_mismatch',
          message: `Math mismatch: subtotal (${receipt.subtotal.toFixed(
            2
          )}) + tax (${receipt.tax.toFixed(2)}) = ${expectedTotal.toFixed(
            2
          )}, but receipt total is ${receipt.total.toFixed(2)}.`,
        });
      }
    }

    // 4. Duplicate detection (exact fileHash OR matching merchant + date + total)
    let isDuplicate = false;
    if (receipt.fileHash) {
      const existingByHash = seenHashes.get(receipt.fileHash);
      if (existingByHash) {
        flags.push({
          type: 'duplicate',
          message: `Duplicate file detected (identical SHA-256 hash to ${existingByHash}).`,
        });
        isDuplicate = true;
      } else {
        seenHashes.set(receipt.fileHash, receipt.id);
      }
    }

    if (
      !isDuplicate &&
      receipt.merchant &&
      receipt.date &&
      receipt.total !== null &&
      Number.isFinite(receipt.total)
    ) {
      const sig = `${normalizeText(receipt.merchant)}|${receipt.date.trim()}|${receipt.total.toFixed(
        2
      )}`;
      const existingBySig = seenSignatures.get(sig);
      if (existingBySig) {
        flags.push({
          type: 'duplicate',
          message: `Possible duplicate expense (matches merchant, date, and total of ${existingBySig}).`,
        });
      } else {
        seenSignatures.set(sig, receipt.id);
      }
    }

    // 5. Policy violation check
    if (receipt.category === 'Meals') {
      const comparableAmount =
        receipt.convertedTotal !== null
          ? receipt.convertedTotal
          : receipt.currency?.toUpperCase() === receipt.targetCurrency.toUpperCase()
          ? receipt.total
          : null;

      if (
        comparableAmount !== null &&
        comparableAmount > policy.maxMealAmount
      ) {
        flags.push({
          type: 'policy_violation',
          message: `Meal expense (${comparableAmount.toFixed(2)} ${
            receipt.targetCurrency
          }) exceeds the ${policy.maxMealAmount.toFixed(2)} ${
            receipt.targetCurrency
          } meal limit.`,
        });
      }
    }

    if (normalizedKeywords.length > 0) {
      const searchableParts = [
        receipt.merchant || '',
        receipt.extractionNotes || '',
        ...receipt.lineItems.map((item) => item.description),
      ];
      const combinedText = searchableParts.join(' ').toLowerCase();
      const matchedKeywords = normalizedKeywords.filter((kw) =>
        combinedText.includes(kw)
      );

      if (matchedKeywords.length > 0) {
        flags.push({
          type: 'policy_violation',
          message: `Restricted keyword(s) detected: ${matchedKeywords.join(', ')}.`,
        });
      }
    }

    return {
      ...receipt,
      flags,
    };
  });
}
