const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { Parser } = require('json2csv');
const { prisma } = require('../config/prisma');
const { paiseToRupees, formatINRPlain } = require('../utils/money');

/**
 * Queries transactions scoped strictly to the authenticated user & export filters.
 */
async function getFilteredTransactionsForExport(userId, query) {
  const where = { userId };

  if (query.scope === 'INCOME') where.type = 'INCOME';
  else if (query.scope === 'EXPENSE') where.type = 'EXPENSE';
  else if (query.scope === 'UPI') where.paymentMethod = 'UPI';

  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.walletId) where.walletId = query.walletId;
  if (query.merchantId) where.merchantId = query.merchantId;

  if (query.month && query.year) {
    const m = parseInt(query.month, 10);
    const y = parseInt(query.year, 10);
    where.date = {
      gte: new Date(y, m - 1, 1),
      lte: new Date(y, m, 0, 23, 59, 59, 999),
    };
  } else if (query.year && !query.month) {
    const y = parseInt(query.year, 10);
    where.date = {
      gte: new Date(y, 0, 1),
      lte: new Date(y, 11, 31, 23, 59, 59, 999),
    };
  } else if (query.startDate || query.endDate) {
    where.date = {};
    if (query.startDate) where.date.gte = new Date(query.startDate);
    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      where.date.lte = end;
    }
  }

  return prisma.transaction.findMany({
    where,
    include: {
      category: true,
      wallet: true,
      merchant: true,
    },
    orderBy: { date: 'desc' },
  });
}

function formatDateISO(d) {
  return new Date(d).toISOString().slice(0, 10);
}

function styleHeaderRow(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A5F' },
  };
  row.alignment = { vertical: 'middle', horizontal: 'left' };
  row.height = 24;
}

async function generateExcelWorkbook(user, transactions, periodLabel) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinLedger Expense Tracker';
  workbook.created = new Date();

  const currencyFormat = '₹#,##0.00';

  // 1. Transaction History
  const txSheet = workbook.addWorksheet('Transaction History');
  txSheet.columns = [
    { header: 'Transaction ID', key: 'id', width: 24 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Description', key: 'description', width: 32 },
    { header: 'Merchant', key: 'merchant', width: 22 },
    { header: 'Payment Method', key: 'paymentMethod', width: 16 },
    { header: 'Amount (INR)', key: 'amount', width: 16 },
    { header: 'Payment Status', key: 'paymentStatus', width: 20 },
    { header: 'Wallet', key: 'wallet', width: 22 },
  ];
  styleHeaderRow(txSheet.getRow(1));
  txSheet.autoFilter = 'A1:J1';

  let totalIncomePaise = 0;
  let totalExpensePaise = 0;

  for (const t of transactions) {
    if (t.type === 'INCOME') totalIncomePaise += t.amountPaise;
    else totalExpensePaise += t.amountPaise;

    txSheet.addRow({
      id: t.id,
      date: formatDateISO(t.date),
      type: t.type,
      category: t.category?.name || 'Uncategorized',
      description: t.description,
      merchant: t.merchantName || t.merchant?.name || '-',
      paymentMethod: t.paymentMethod,
      amount: paiseToRupees(t.amountPaise),
      paymentStatus: t.paymentStatus,
      wallet: t.wallet?.name || '-',
    });
  }
  txSheet.getColumn('amount').numFmt = currencyFormat;

  const txTotalRow = txSheet.addRow({
    id: 'SUMMARY',
    description: `Income: ${formatINRPlain(totalIncomePaise)} | Expense: ${formatINRPlain(totalExpensePaise)}`,
    paymentMethod: 'Net Balance',
    amount: paiseToRupees(totalIncomePaise - totalExpensePaise),
  });
  txTotalRow.font = { bold: true };
  txTotalRow.getCell('amount').numFmt = currencyFormat;

  // 2. Income Summary
  const incomeSheet = workbook.addWorksheet('Income Summary');
  incomeSheet.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Category', key: 'category', width: 22 },
    { header: 'Description', key: 'description', width: 32 },
    { header: 'Wallet', key: 'wallet', width: 22 },
    { header: 'Payment Method', key: 'paymentMethod', width: 16 },
    { header: 'Amount (INR)', key: 'amount', width: 16 },
  ];
  styleHeaderRow(incomeSheet.getRow(1));
  incomeSheet.autoFilter = 'A1:F1';
  const incomeTxs = transactions.filter((t) => t.type === 'INCOME');
  for (const t of incomeTxs) {
    incomeSheet.addRow({
      date: formatDateISO(t.date),
      category: t.category?.name || 'Other Income',
      description: t.description,
      wallet: t.wallet?.name || '-',
      paymentMethod: t.paymentMethod,
      amount: paiseToRupees(t.amountPaise),
    });
  }
  incomeSheet.getColumn('amount').numFmt = currencyFormat;
  const incTotal = incomeSheet.addRow({
    description: 'TOTAL INCOME',
    amount: paiseToRupees(totalIncomePaise),
  });
  incTotal.font = { bold: true };
  incTotal.getCell('amount').numFmt = currencyFormat;

  // 3. Expense Summary
  const expenseSheet = workbook.addWorksheet('Expense Summary');
  expenseSheet.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Category', key: 'category', width: 22 },
    { header: 'Description', key: 'description', width: 32 },
    { header: 'Merchant', key: 'merchant', width: 22 },
    { header: 'Wallet', key: 'wallet', width: 22 },
    { header: 'Status', key: 'paymentStatus', width: 18 },
    { header: 'Amount (INR)', key: 'amount', width: 16 },
  ];
  styleHeaderRow(expenseSheet.getRow(1));
  expenseSheet.autoFilter = 'A1:G1';
  const expenseTxs = transactions.filter((t) => t.type === 'EXPENSE');
  for (const t of expenseTxs) {
    expenseSheet.addRow({
      date: formatDateISO(t.date),
      category: t.category?.name || 'Others',
      description: t.description,
      merchant: t.merchantName || t.merchant?.name || '-',
      wallet: t.wallet?.name || '-',
      paymentStatus: t.paymentStatus,
      amount: paiseToRupees(t.amountPaise),
    });
  }
  expenseSheet.getColumn('amount').numFmt = currencyFormat;
  const expTotal = expenseSheet.addRow({
    description: 'TOTAL EXPENSES',
    amount: paiseToRupees(totalExpensePaise),
  });
  expTotal.font = { bold: true };
  expTotal.getCell('amount').numFmt = currencyFormat;

  // 4. Category Analysis
  const catSheet = workbook.addWorksheet('Category Analysis');
  catSheet.columns = [
    { header: 'Category', key: 'category', width: 24 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Transactions', key: 'count', width: 14 },
    { header: 'Total Amount (INR)', key: 'amount', width: 18 },
    { header: 'Share (%)', key: 'share', width: 14 },
  ];
  styleHeaderRow(catSheet.getRow(1));
  catSheet.autoFilter = 'A1:E1';
  const catAgg = {};
  for (const t of transactions) {
    const key = `${t.type}:${t.category?.name || 'Others'}`;
    if (!catAgg[key]) {
      catAgg[key] = { category: t.category?.name || 'Others', type: t.type, count: 0, paise: 0 };
    }
    catAgg[key].count += 1;
    catAgg[key].paise += t.amountPaise;
  }
  Object.values(catAgg)
    .sort((a, b) => b.paise - a.paise)
    .forEach((c) => {
      const denom = c.type === 'INCOME' ? totalIncomePaise : totalExpensePaise;
      const pct = denom > 0 ? ((c.paise / denom) * 100).toFixed(1) + '%' : '0.0%';
      catSheet.addRow({
        category: c.category,
        type: c.type,
        count: c.count,
        amount: paiseToRupees(c.paise),
        share: pct,
      });
    });
  catSheet.getColumn('amount').numFmt = currencyFormat;

  // 5. Monthly Summary
  const monthSheet = workbook.addWorksheet('Monthly Summary');
  monthSheet.columns = [
    { header: 'Month', key: 'month', width: 16 },
    { header: 'Income (INR)', key: 'income', width: 18 },
    { header: 'Expenses (INR)', key: 'expense', width: 18 },
    { header: 'Net Savings (INR)', key: 'savings', width: 18 },
    { header: 'Transactions', key: 'count', width: 14 },
  ];
  styleHeaderRow(monthSheet.getRow(1));
  monthSheet.autoFilter = 'A1:E1';
  const monthAgg = {};
  for (const t of transactions) {
    const ym = formatDateISO(t.date).slice(0, 7);
    if (!monthAgg[ym]) {
      monthAgg[ym] = { month: ym, incomePaise: 0, expensePaise: 0, count: 0 };
    }
    if (t.type === 'INCOME') monthAgg[ym].incomePaise += t.amountPaise;
    else monthAgg[ym].expensePaise += t.amountPaise;
    monthAgg[ym].count += 1;
  }
  Object.values(monthAgg)
    .sort((a, b) => a.month.localeCompare(b.month))
    .forEach((m) => {
      monthSheet.addRow({
        month: m.month,
        income: paiseToRupees(m.incomePaise),
        expense: paiseToRupees(m.expensePaise),
        savings: paiseToRupees(m.incomePaise - m.expensePaise),
        count: m.count,
      });
    });
  monthSheet.getColumn('income').numFmt = currencyFormat;
  monthSheet.getColumn('expense').numFmt = currencyFormat;
  monthSheet.getColumn('savings').numFmt = currencyFormat;

  // Metadata note on first sheet header info
  txSheet.views = [{ state: 'frozen', ySplit: 1 }];
  return workbook.xlsx.writeBuffer();
}

function generatePdfReport(user, transactions, periodLabel) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let totalIncomePaise = 0;
    let totalExpensePaise = 0;
    const catTotals = {};
    const methodTotals = {};

    for (const t of transactions) {
      if (t.type === 'INCOME') totalIncomePaise += t.amountPaise;
      else {
        totalExpensePaise += t.amountPaise;
        const cName = t.category?.name || 'Others';
        catTotals[cName] = (catTotals[cName] || 0) + t.amountPaise;
      }
      methodTotals[t.paymentMethod] = (methodTotals[t.paymentMethod] || 0) + t.amountPaise;
    }
    const netSavingsPaise = totalIncomePaise - totalExpensePaise;

    // Header banner
    doc.rect(0, 0, doc.page.width, 84).fill('#1E3A5F');
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('FinLedger Financial Report', 40, 24);
    doc.fontSize(10).font('Helvetica').text(`Account Holder: ${user.name} (${user.email})   |   Period: ${periodLabel}`, 40, 52);

    doc.fillColor('#64748B').fontSize(9).text(`Generated: ${new Date().toLocaleString('en-IN')}`, 40, 96);

    // Summary KPI Cards
    const cardY = 116;
    const cardW = 165;
    const cards = [
      { label: 'Total Income', value: formatINRPlain(totalIncomePaise), color: '#15803D' },
      { label: 'Total Expenses', value: formatINRPlain(totalExpensePaise), color: '#DC2626' },
      { label: 'Net Savings', value: formatINRPlain(netSavingsPaise), color: '#1E3A5F' },
    ];
    cards.forEach((c, idx) => {
      const x = 40 + idx * (cardW + 10);
      doc.roundedRect(x, cardY, cardW, 56, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.fillColor('#64748B').fontSize(9).font('Helvetica').text(c.label, x + 12, cardY + 12);
      doc.fillColor(c.color).fontSize(13).font('Helvetica-Bold').text(c.value, x + 12, cardY + 28);
    });

    // Category-wise Bar Chart (vector graphics)
    let y = 192;
    doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text('Category-Wise Expense Breakdown', 40, y);
    y += 20;

    const topCats = Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7);

    if (topCats.length === 0) {
      doc.fillColor('#64748B').fontSize(10).font('Helvetica').text('No expenses recorded in this period.', 40, y);
      y += 24;
    } else {
      const maxVal = topCats[0][1] || 1;
      for (const [catName, val] of topCats) {
        const barMaxW = 240;
        const barW = Math.max(4, Math.round((val / maxVal) * barMaxW));
        doc.fillColor('#334155').fontSize(9).font('Helvetica').text(catName.slice(0, 22), 40, y + 3, { width: 130 });
        doc.rect(175, y, barW, 12).fill('#1E3A5F');
        doc.fillColor('#0F172A').fontSize(9).font('Helvetica-Bold').text(formatINRPlain(val), 425, y + 2, { width: 130, align: 'right' });
        y += 20;
      }
    }

    // Payment Method Summary
    y += 12;
    doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text('Payment Method Summary', 40, y);
    y += 18;
    const methodEntries = Object.entries(methodTotals);
    if (methodEntries.length === 0) {
      doc.fillColor('#64748B').fontSize(10).font('Helvetica').text('No payment method data.', 40, y);
      y += 18;
    } else {
      for (const [method, val] of methodEntries) {
        doc.fillColor('#334155').fontSize(9).font('Helvetica').text(`${method}:`, 40, y);
        doc.fillColor('#0F172A').font('Helvetica-Bold').text(formatINRPlain(val), 180, y);
        y += 16;
      }
    }

    // Transaction History Table
    y += 14;
    if (y > 680) {
      doc.addPage();
      y = 40;
    }
    doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text(`Transaction History (${transactions.length} records)`, 40, y);
    y += 18;

    const drawTableHeader = (topY) => {
      doc.rect(40, topY, 515, 20).fill('#1E3A5F');
      doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold');
      doc.text('Date', 46, topY + 6, { width: 62 });
      doc.text('Type', 110, topY + 6, { width: 48 });
      doc.text('Category', 160, topY + 6, { width: 90 });
      doc.text('Description', 252, topY + 6, { width: 135 });
      doc.text('Method', 390, topY + 6, { width: 65 });
      doc.text('Amount', 458, topY + 6, { width: 90, align: 'right' });
    };

    drawTableHeader(y);
    y += 22;

    for (const t of transactions.slice(0, 200)) {
      if (y > 760) {
        doc.addPage();
        y = 40;
        drawTableHeader(y);
        y += 22;
      }
      doc.fillColor('#334155').fontSize(8).font('Helvetica');
      doc.text(formatDateISO(t.date), 46, y, { width: 62 });
      doc.fillColor(t.type === 'INCOME' ? '#15803D' : '#DC2626').text(t.type, 110, y, { width: 48 });
      doc.fillColor('#334155').text((t.category?.name || '-').slice(0, 18), 160, y, { width: 90 });
      doc.text((t.description || '-').slice(0, 28), 252, y, { width: 135 });
      doc.text(t.paymentMethod, 390, y, { width: 65 });
      doc.fillColor('#0F172A').font('Helvetica-Bold').text(formatINRPlain(t.amountPaise), 458, y, { width: 90, align: 'right' });
      y += 16;
      doc.moveTo(40, y - 2).lineTo(555, y - 2).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
    }

    doc.end();
  });
}

function generateCsvExport(transactions) {
  const rows = transactions.map((t) => ({
    'Transaction ID': t.id,
    Date: formatDateISO(t.date),
    Type: t.type,
    Category: t.category?.name || '',
    Subcategory: t.subcategory || '',
    Description: t.description,
    Merchant: t.merchantName || t.merchant?.name || '',
    'Payment Method': t.paymentMethod,
    'Amount (INR)': paiseToRupees(t.amountPaise).toFixed(2),
    'Payment Status': t.paymentStatus,
    Wallet: t.wallet?.name || '',
    Notes: t.notes || '',
  }));

  const fields = [
    'Transaction ID',
    'Date',
    'Type',
    'Category',
    'Subcategory',
    'Description',
    'Merchant',
    'Payment Method',
    'Amount (INR)',
    'Payment Status',
    'Wallet',
    'Notes',
  ];

  const parser = new Parser({ fields });
  return parser.parse(rows);
}

module.exports = {
  getFilteredTransactionsForExport,
  generateExcelWorkbook,
  generatePdfReport,
  generateCsvExport,
};
