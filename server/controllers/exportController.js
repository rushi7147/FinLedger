const asyncHandler = require('../utils/asyncHandler');
const {
  getFilteredTransactionsForExport,
  generateExcelWorkbook,
  generatePdfReport,
  generateCsvExport,
} = require('../services/exportService');

function resolvePeriodLabel(query) {
  if (query.month && query.year) {
    const d = new Date(parseInt(query.year, 10), parseInt(query.month, 10) - 1, 1);
    return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }
  if (query.year) return `Year ${query.year}`;
  if (query.startDate || query.endDate) {
    return `${query.startDate || 'Start'} to ${query.endDate || 'Present'}`;
  }
  return 'All Time';
}

const exportExcel = asyncHandler(async (req, res) => {
  const transactions = await getFilteredTransactionsForExport(req.user.id, req.query);
  const periodLabel = resolvePeriodLabel(req.query);
  const buffer = await generateExcelWorkbook(req.user, transactions, periodLabel);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="expense-report-${Date.now()}.xlsx"`
  );
  res.send(Buffer.from(buffer));
});

const exportPdf = asyncHandler(async (req, res) => {
  const transactions = await getFilteredTransactionsForExport(req.user.id, req.query);
  const periodLabel = resolvePeriodLabel(req.query);
  const pdfBuffer = await generatePdfReport(req.user, transactions, periodLabel);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="expense-report-${Date.now()}.pdf"`
  );
  res.send(pdfBuffer);
});

const exportCsv = asyncHandler(async (req, res) => {
  const transactions = await getFilteredTransactionsForExport(req.user.id, req.query);
  const csvString = generateCsvExport(transactions);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="expense-report-${Date.now()}.csv"`
  );
  res.send(csvString);
});

module.exports = { exportExcel, exportPdf, exportCsv };
