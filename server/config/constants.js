const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Food & Dining', icon: 'Utensils', color: '#D97706', subcategories: ['Restaurants', 'Cafes', 'Takeout', 'Snacks'] },
  { name: 'Groceries', icon: 'ShoppingCart', color: '#059669', subcategories: ['Supermarket', 'Vegetables', 'Dairy', 'Household'] },
  { name: 'Transportation', icon: 'Car', color: '#2563EB', subcategories: ['Fuel', 'Cab / Auto', 'Metro / Bus', 'Parking'] },
  { name: 'Shopping', icon: 'ShoppingBag', color: '#7C3AED', subcategories: ['Clothing', 'Electronics', 'Online Shopping', 'Home'] },
  { name: 'Housing', icon: 'Home', color: '#1E3A5F', subcategories: ['Rent', 'Maintenance', 'Repairs', 'Furnishing'] },
  { name: 'Bills & Utilities', icon: 'Zap', color: '#EA580C', subcategories: ['Electricity', 'Water', 'Internet', 'Mobile Recharge'] },
  { name: 'Healthcare', icon: 'HeartPulse', color: '#DC2626', subcategories: ['Doctor', 'Pharmacy', 'Lab Tests', 'Insurance'] },
  { name: 'Entertainment', icon: 'Film', color: '#DB2777', subcategories: ['Movies', 'Games', 'Events', 'Outings'] },
  { name: 'Education', icon: 'GraduationCap', color: '#0284C7', subcategories: ['Courses', 'Books', 'Tuition', 'Certifications'] },
  { name: 'Travel', icon: 'Plane', color: '#0D9488', subcategories: ['Flights', 'Trains', 'Hotels', 'Sightseeing'] },
  { name: 'Personal Care', icon: 'Sparkles', color: '#9333EA', subcategories: ['Salon', 'Fitness', 'Skincare', 'Wellness'] },
  { name: 'Subscriptions', icon: 'Repeat', color: '#4F46E5', subcategories: ['Streaming', 'Software', 'News', 'Cloud'] },
  { name: 'Investments', icon: 'TrendingUp', color: '#15803D', subcategories: ['Mutual Funds', 'Stocks', 'FD / RD', 'PPF / NPS'] },
  { name: 'Others', icon: 'MoreHorizontal', color: '#64748B', subcategories: ['Miscellaneous', 'Gifts', 'Donations'] },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salary', icon: 'Briefcase', color: '#15803D', subcategories: ['Monthly Salary', 'Bonus', 'Reimbursement'] },
  { name: 'Business', icon: 'Building2', color: '#0D9488', subcategories: ['Sales', 'Consulting', 'Retainer'] },
  { name: 'Freelance', icon: 'Laptop', color: '#2563EB', subcategories: ['Projects', 'Design', 'Development'] },
  { name: 'Investments', icon: 'LineChart', color: '#059669', subcategories: ['Dividends', 'Interest', 'Capital Gains'] },
  { name: 'Rental Income', icon: 'Key', color: '#1E3A5F', subcategories: ['Property Rent', 'Equipment Rent'] },
  { name: 'Other Income', icon: 'Wallet', color: '#64748B', subcategories: ['Cashback', 'Refunds', 'Gifts'] },
];

const PAYMENT_METHODS = ['UPI', 'CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER', 'OTHER'];
const WALLET_TYPES = ['CASH', 'BANK', 'UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'OTHER'];
const PAYMENT_STATUSES = ['COMPLETED', 'UNVERIFIED', 'PENDING', 'FAILED', 'CANCELLED', 'VERIFICATION_REQUIRED'];
const UPI_APPS = ['GPAY', 'PHONEPE', 'PAYTM', 'BHIM', 'OTHER'];

module.exports = {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  PAYMENT_METHODS,
  WALLET_TYPES,
  PAYMENT_STATUSES,
  UPI_APPS,
};
