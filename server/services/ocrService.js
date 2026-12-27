const os = require('os');
const Tesseract = require('tesseract.js');
const { rupeesToPaise } = require('../utils/money');

const CATEGORY_KEYWORDS = [
  { category: 'Food & Dining', keywords: ['restaurant', 'cafe', 'coffee', 'bistro', 'swiggy', 'zomato', 'pizza', 'burger', 'bakery', 'dine', 'kitchen', 'hotel'] },
  { category: 'Groceries', keywords: ['mart', 'supermarket', 'grocery', 'dmart', 'bigbasket', 'blinkit', 'zepto', 'fresh', 'organic', 'dairy', 'kirana'] },
  { category: 'Transportation', keywords: ['fuel', 'petrol', 'diesel', 'uber', 'ola', 'rapido', 'metro', 'toll', 'parking', 'hpcl', 'bpcl', 'indian oil'] },
  { category: 'Healthcare', keywords: ['pharmacy', 'medical', 'hospital', 'clinic', 'apollo', 'medplus', 'pharmeasy', 'health', 'diagnostic'] },
  { category: 'Shopping', keywords: ['amazon', 'flipkart', 'myntra', 'retail', 'mall', 'apparel', 'fashion', 'electronics', 'store'] },
  { category: 'Bills & Utilities', keywords: ['electricity', 'bescom', 'water', 'broadband', 'airtel', 'jio', 'recharge', 'bill', 'gas'] },
  { category: 'Entertainment', keywords: ['cinema', 'pvr', 'inox', 'bookmyshow', 'movie', 'theatre'] },
  { category: 'Travel', keywords: ['irctc', 'indigo', 'airlines', 'flight', 'makemytrip', 'resort', 'lodge'] },
];

function suggestCategory(text) {
  const lower = (text || '').toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.category;
    }
  }
  return 'Others';
}

function parseReceiptText(rawText) {
  const lines = (rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Merchant is typically the first prominent non-numeric line
  let extractedMerchant = '';
  for (const line of lines.slice(0, 5)) {
    if (line.length >= 3 && !/^\d+$/.test(line) && !/invoice|receipt|tax|gst/i.test(line)) {
      extractedMerchant = line.replace(/[^a-zA-Z0-9\s&.-]/g, '').trim().slice(0, 60);
      if (extractedMerchant.length >= 3) break;
    }
  }

  // Extract total amount: look for lines containing Total / Grand Total / Net Amount / Amount Paid
  let extractedAmountPaise = null;
  const totalRegex = /(?:grand\s*total|net\s*amount|total\s*amount|amount\s*payable|total|paid)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i;
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = lines[i].match(totalRegex);
    if (match && match[1]) {
      try {
        const paise = rupeesToPaise(match[1]);
        if (paise > 0) {
          extractedAmountPaise = paise;
          break;
        }
      } catch {
        // ignore invalid match
      }
    }
  }

  // Fallback: largest currency value in text
  if (!extractedAmountPaise) {
    const numMatches = [...(rawText || '').matchAll(/(?:rs\.?|inr|₹)\s*([\d,]+\.\d{1,2}|\d[\d,]*)/gi)];
    let maxVal = 0;
    for (const m of numMatches) {
      try {
        const p = rupeesToPaise(m[1]);
        if (p > maxVal && p < 100000000) maxVal = p;
      } catch {
        // ignore
      }
    }
    if (maxVal > 0) extractedAmountPaise = maxVal;
  }

  // Extract tax amount
  let extractedTaxPaise = null;
  const taxRegex = /(?:gst|cgst|sgst|igst|tax|vat)\s*(?:@?\s*\d+(?:\.\d+)?%)?\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i;
  const taxMatch = (rawText || '').match(taxRegex);
  if (taxMatch && taxMatch[1]) {
    try {
      const taxP = rupeesToPaise(taxMatch[1]);
      if (taxP > 0 && (!extractedAmountPaise || taxP < extractedAmountPaise)) {
        extractedTaxPaise = taxP;
      }
    } catch {
      // ignore
    }
  }

  // Extract date (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD MMM YYYY)
  let extractedDate = null;
  const datePatterns = [
    /\b(\d{4}-\d{2}-\d{2})\b/,
    /\b(\d{2}[\/\-]\d{2}[\/\-]\d{4})\b/,
    /\b(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4})\b/i,
  ];
  for (const pat of datePatterns) {
    const m = (rawText || '').match(pat);
    if (m && m[1]) {
      let candidate = m[1];
      if (/^\d{2}[\/\-]\d{2}[\/\-]\d{4}$/.test(candidate)) {
        const [dd, mm, yyyy] = candidate.split(/[\/\-]/);
        candidate = `${yyyy}-${mm}-${dd}`;
      }
      const parsed = new Date(candidate);
      if (!Number.isNaN(parsed.getTime())) {
        extractedDate = parsed;
        break;
      }
    }
  }

  const suggestedCategory = suggestCategory(rawText);
  const extractedDescription = extractedMerchant
    ? `Receipt from ${extractedMerchant}`
    : 'Scanned receipt expense';

  return {
    extractedMerchant: extractedMerchant || 'Unknown Merchant',
    extractedAmountPaise,
    extractedTaxPaise,
    extractedDate: extractedDate || new Date(),
    extractedDescription,
    suggestedCategory,
  };
}

async function scanReceiptImage(filePath) {
  let rawText = '';
  let worker = null;

  try {
    worker = await new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('OCR initialization timed out'));
        }
      }, 15000);

      Tesseract.createWorker('eng', 1, {
        cachePath: os.tmpdir(),
        errorHandler: (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        },
      })
        .then((w) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(w);
          } else {
            w.terminate().catch(() => {});
          }
        })
        .catch((err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        });
    });

    const result = await worker.recognize(filePath);
    rawText = result?.data?.text || '';
  } catch (err) {
    console.warn('[OCR Warning] Tesseract unavailable, returning empty parse for manual entry:', err?.message || err);
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }

  const parsed = parseReceiptText(rawText);
  return {
    rawText,
    ...parsed,
  };
}

module.exports = { scanReceiptImage, parseReceiptText, suggestCategory };
