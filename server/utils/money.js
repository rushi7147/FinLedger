/**
 * Money helpers: all monetary values are persisted as integer paise (1 INR = 100 paise)
 * to eliminate floating-point rounding discrepancies.
 */

function rupeesToPaise(value) {
  if (value === null || value === undefined || value === '') return 0;
  const num = typeof value === 'string' ? parseFloat(value.replace(/,/g, '')) : Number(value);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

function paiseToRupees(paise) {
  const intVal = Number.isInteger(paise) ? paise : Math.round(Number(paise) || 0);
  return intVal / 100;
}

function formatINR(paise, locale = 'en-IN') {
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat(locale || 'en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

function formatINRPlain(paise) {
  const rupees = paiseToRupees(paise);
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees)}`;
}

module.exports = {
  rupeesToPaise,
  paiseToRupees,
  formatINR,
  formatINRPlain,
};
