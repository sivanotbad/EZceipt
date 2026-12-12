export interface FxConversionResult {
  convertedTotal: number | null;
  exchangeRate: number | null;
  rateDateUsed: string | null;
}

const rateCache = new Map<string, { rate: number; dateUsed: string }>();

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isValidIsoDate(date: string | null | undefined): date is string {
  if (!date) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(date.trim());
}

async function fetchFrankfurterRate(
  from: string,
  to: string,
  date: string | null
): Promise<{ rate: number; dateUsed: string } | null> {
  const dateSegment = isValidIsoDate(date) ? date.trim() : 'latest';
  const cacheKey = `${dateSegment}:${from}:${to}`;
  const cached = rateCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const tryFetch = async (segment: string) => {
    const url = `https://api.frankfurter.app/${segment}?from=${encodeURIComponent(
      from
    )}&to=${encodeURIComponent(to)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };
    const rate = data?.rates?.[to];
    if (typeof rate !== 'number' || !Number.isFinite(rate)) {
      return null;
    }
    return {
      rate,
      dateUsed: data.date || segment,
    };
  };

  let result = await tryFetch(dateSegment);

  // Fall back to /latest if historical date is unavailable or in the future
  if (!result && dateSegment !== 'latest') {
    result = await tryFetch('latest');
  }

  if (result) {
    rateCache.set(cacheKey, result);
  }

  return result;
}

/**
 * Deterministic currency conversion using historical Frankfurter API rates
 * for the receipt's date, falling back to /latest when date is missing or unavailable.
 */
export async function convertCurrency(
  amount: number | null,
  fromCurrency: string | null,
  toCurrency: string,
  date: string | null
): Promise<FxConversionResult> {
  if (amount === null || !Number.isFinite(amount) || !fromCurrency) {
    return {
      convertedTotal: null,
      exchangeRate: null,
      rateDateUsed: null,
    };
  }

  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
    return {
      convertedTotal: null,
      exchangeRate: null,
      rateDateUsed: null,
    };
  }

  if (from === to) {
    return {
      convertedTotal: roundCurrency(amount),
      exchangeRate: 1,
      rateDateUsed: isValidIsoDate(date) ? date : 'same-currency',
    };
  }

  try {
    const fx = await fetchFrankfurterRate(from, to, date);
    if (!fx) {
      return {
        convertedTotal: null,
        exchangeRate: null,
        rateDateUsed: null,
      };
    }

    return {
      convertedTotal: roundCurrency(amount * fx.rate),
      exchangeRate: fx.rate,
      rateDateUsed: fx.dateUsed,
    };
  } catch {
    return {
      convertedTotal: null,
      exchangeRate: null,
      rateDateUsed: null,
    };
  }
}
