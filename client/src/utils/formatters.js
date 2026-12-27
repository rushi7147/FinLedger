export function formatCurrency(paise, locale = 'en-IN', currency = 'INR') {
  const rupees = (Number(paise) || 0) / 100;
  return new Intl.NumberFormat(locale || 'en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function paiseToInputValue(paise) {
  if (paise === null || paise === undefined) return '';
  return (Number(paise) / 100).toFixed(2);
}

export function formatDate(dateInput, format = 'DD MMM YYYY') {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';

  if (format === 'YYYY-MM-DD') {
    return d.toISOString().slice(0, 10);
  }
  if (format === 'DD/MM/YYYY') {
    return d.toLocaleDateString('en-GB');
  }
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toDateInputString(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDevanagariDigits(str) {
  const map = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
  return String(str || '').replace(/[०-९]/g, (d) => map[d] || d);
}

function titleCase(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Parses English and Hindi voice commands for transactions, e.g.:
 * - "Pay 500 rupees to Reliance Store for groceries."
 * - "Pay 250 rupees for lunch at a restaurant."
 * - "Spent 1200 rupees at Amazon for shopping."
 * - "रिलायंस स्टोर को 500 रुपये किराना के लिए"
 */
export function parseVoiceExpense(transcript, categories = []) {
  const cleaned = normalizeDevanagariDigits(transcript)
    .replace(/[।.!?]+$/g, '')
    .trim();
  const lower = cleaned.toLowerCase();

  // 1. Amount extraction
  let amount = '';
  const amtMatch = cleaned.match(
    /(?:rs\.?|inr|₹|rupees?|रुपये|रुपए|रुपया|rupaye)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹|rupees?|रुपये|रुपए|रुपया|rupaye)?/i
  );
  if (amtMatch && amtMatch[1]) {
    amount = amtMatch[1].replace(/,/g, '');
  }

  // 2. Date extraction (English + Hindi)
  const today = new Date();
  let date = toDateInputString(today);
  if (lower.includes('yesterday') || lower.includes('कल')) {
    const yest = new Date(today);
    yest.setDate(yest.getDate() - 1);
    date = toDateInputString(yest);
  }

  // 3. Merchant Name extraction (English + Hindi connectors)
  let merchantName = '';
  const merchantPatterns = [
    // "to Reliance Store for groceries" / "at Amazon for shopping" / "at a restaurant"
    /(?:\bto\b|\bat\b|\bfrom\b)\s+(?:(?:a|an|the)\s+)?(.+?)(?:\s+(?:\bfor\b|\bon\b|\btoday\b|\byesterday\b|\bvia\b|\busing\b)\b|$)/i,
    // Hindi/Hinglish: "Reliance Store ko" / "रिलायंस स्टोर को" / "रिलायंस स्टोर पर"
    /^(.+?)\s+(?:को|पर|में|ko|par|mein)\s+\d+/i,
    /(?:\d+\s*(?:रुपये|रुपए|rupees?|rupaye|rs\.?|₹)?\s+)(.+?)\s+(?:को|पर|ko|par)\b/i,
  ];

  for (const pat of merchantPatterns) {
    const m = cleaned.match(pat);
    if (m && m[1]) {
      const candidate = m[1]
        .replace(/^(?:a|an|the)\s+/i, '')
        .replace(/^(?:pay|paid|spent|send|sent)\s+/i, '')
        .trim();
      if (candidate && !/^\d+(?:\.\d+)?$/.test(candidate)) {
        merchantName = titleCase(candidate);
        break;
      }
    }
  }

  // 4. Description / Purpose extraction
  let description = '';
  const purposeMatchEn = cleaned.match(
    /(?:\bfor\b|\bon\b)\s+(.+?)(?:\s+(?:\bat\b|\bto\b|\bfrom\b|\btoday\b|\byesterday\b|\bvia\b)\b|$)/i
  );
  const purposeMatchHi = cleaned.match(/([^\d]+?)\s+(?:के लिए|ke liye)\b/i);

  let rawPurpose = '';
  if (purposeMatchEn && purposeMatchEn[1]) {
    rawPurpose = purposeMatchEn[1].replace(/^(?:a|an|the|my)\s+/i, '').trim();
  } else if (purposeMatchHi && purposeMatchHi[1]) {
    rawPurpose = purposeMatchHi[1]
      .replace(/^.*(?:को|पर|में|रुपये|रुपए|rupaye)\s+/i, '')
      .trim();
  }

  if (rawPurpose) {
    const pLower = rawPurpose.toLowerCase();
    if (pLower === 'groceries' || pLower === 'grocery' || pLower === 'किराना' || pLower === 'राशन') {
      description = 'Grocery purchase';
    } else if (pLower === 'shopping' || pLower === 'खरीदारी' || pLower === 'शॉपिंग') {
      description = 'Shopping purchase';
    } else {
      description = rawPurpose.charAt(0).toUpperCase() + rawPurpose.slice(1);
    }
  } else if (merchantName) {
    description = `Payment to ${merchantName}`;
  } else {
    description = cleaned;
  }

  // 5. Category matching (English + Hindi)
  const keywordMap = [
    {
      cat: 'Groceries',
      words: ['grocery', 'groceries', 'vegetables', 'milk', 'supermarket', 'dmart', 'fruits', 'kirana', 'ration', 'किराना', 'राशन', 'सब्जी', 'दूध'],
    },
    {
      cat: 'Food & Dining',
      words: ['lunch', 'dinner', 'breakfast', 'coffee', 'tea', 'food', 'restaurant', 'cafe', 'snack', 'swiggy', 'zomato', 'खाना', 'नाश्ता', 'भोजन', 'लंच', 'डिनर', 'चाय', 'रेस्टोरेंट'],
    },
    {
      cat: 'Shopping',
      words: ['shopping', 'clothes', 'shoes', 'amazon', 'flipkart', 'myntra', 'shirt', 'mall', 'खरीदारी', 'शॉपिंग', 'कपड़े'],
    },
    {
      cat: 'Transportation',
      words: ['cab', 'uber', 'ola', 'auto', 'petrol', 'diesel', 'fuel', 'metro', 'bus', 'train', 'parking', 'पेट्रोल', 'ऑटो', 'कैब', 'किराया'],
    },
    {
      cat: 'Bills & Utilities',
      words: ['bill', 'electricity', 'water', 'internet', 'wifi', 'recharge', 'mobile', 'broadband', 'बिल', 'बिजली', 'रिचार्ज', 'पानी'],
    },
    {
      cat: 'Healthcare',
      words: ['medicine', 'pharmacy', 'doctor', 'hospital', 'clinic', 'medical', 'दवाई', 'दवा', 'डॉक्टर', 'अस्पताल'],
    },
    {
      cat: 'Entertainment',
      words: ['movie', 'cinema', 'ticket', 'game', 'फिल्म', 'सिनेमा', 'टिकट'],
    },
    {
      cat: 'Travel',
      words: ['flight', 'hotel', 'trip', 'travel', 'यात्रा', 'होटल', 'ट्रेन'],
    },
    {
      cat: 'Education',
      words: ['book', 'course', 'tuition', 'school', 'college', 'फीस', 'किताब'],
    },
  ];

  let matchedCategoryId = '';
  for (const entry of keywordMap) {
    if (entry.words.some((w) => lower.includes(w))) {
      const found = categories.find(
        (c) => c.type === 'EXPENSE' && c.name.toLowerCase() === entry.cat.toLowerCase()
      );
      if (found) {
        matchedCategoryId = found.id;
        break;
      }
    }
  }

  if (!matchedCategoryId) {
    const others = categories.find((c) => c.type === 'EXPENSE' && c.name === 'Others');
    if (others) matchedCategoryId = others.id;
  }

  // 6. Payment method detection
  let paymentMethod = 'UPI';
  if (lower.includes('cash') || lower.includes('नकद')) paymentMethod = 'CASH';
  else if (lower.includes('credit card')) paymentMethod = 'CREDIT_CARD';
  else if (lower.includes('debit card')) paymentMethod = 'DEBIT_CARD';
  else if (lower.includes('bank')) paymentMethod = 'BANK_TRANSFER';

  return {
    amount,
    merchantName,
    description,
    date,
    categoryId: matchedCategoryId,
    paymentMethod,
  };
}
