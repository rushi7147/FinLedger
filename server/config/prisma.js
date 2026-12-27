const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

// Enable SQLite foreign key constraints, WAL mode, and verify schema sync on startup
async function initDatabase() {
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;');
  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');

  const txCols = await prisma.$queryRawUnsafe('PRAGMA table_info("Transaction");');
  const colNames = new Set(txCols.map((c) => c.name));
  if (!colNames.has('merchantName') || !colNames.has('entrySource')) {
    throw new Error(
      'Database schema is out of sync (missing Transaction.merchantName / entrySource). Stop the server and run: npx prisma migrate deploy && npx prisma generate'
    );
  }
}

module.exports = { prisma, initDatabase };
