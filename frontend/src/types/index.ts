// User and Auth Types
export type UserRole = 'admin' | 'standard';
export type UserStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  status: UserStatus;
  chart_library: 'recharts' | 'echarts';
  financial_year: 'jan-dec' | 'jul-jun';
  created_at: string;
  updated_at: string;
}

// Portfolio Group Types
export interface PortfolioGroup {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  /** 3-char currency code — all group-level reports are expressed in this currency. */
  base_currency: string;
  created_at: string;
  updated_at: string;
  /** Portfolios belonging to this group — populated by GET /api/groups */
  portfolios?: Portfolio[];
}

// Group Report Types
export interface GroupPortfolioBreakdown {
  id: string;
  name: string;
  currency: string;
  fx_rate: number;
  total_value: number;       total_value_base: number;
  invested_value: number;    invested_value_base: number;
  cash_balance: number;      cash_balance_base: number;
  total_cost: number;        total_cost_base: number;
  total_gain: number;        total_gain_base: number;
  ytd_return: number;        ytd_return_base: number;
  fy_ytd_return: number;     fy_ytd_return_base: number;
}

export interface GroupSummary {
  base_currency: string;
  total_value: number;
  invested_value: number;
  cash_balance: number;
  total_cost: number;
  total_gain: number;
  total_gain_pct: number;
  ytd_return: number;
  ytd_return_pct: number;
  fy_ytd_return: number;
  fy_ytd_return_pct: number;
  fy_start_date: string;
  portfolios: GroupPortfolioBreakdown[];
}

export interface GroupCapitalGain extends CapitalGain {
  portfolio_id: string;
  portfolio_name: string;
  portfolio_currency: string;
  fx_rate: number;
  net_gain_base: number;   // net_gain converted to group base currency
  gross_gain_base: number; // gross_gain converted to group base currency
}

export interface GroupPortfolioTax {
  portfolio_id: string;
  portfolio_name: string;
  portfolio_currency: string;
  fx_rate: number;
  dividends_received: number;
  interest_received: number;
  other_income_received: number;
  foreign_tax_withheld: number;
  capital_gains_short_term: number;
  capital_gains_long_term: number;
  cgt_discount_applied: number;
  total_taxable_income: number;
}

export interface ReconcileEntry {
  date: string;
  type: string;
  symbol: string;
  qty: number;
  amount: number;
}

export interface ReconcileDateShift extends ReconcileEntry {
  database_date: string;
  moomoo_date: string;
  days_diff: number;
}

export interface ReconcileAggregatedMatch {
  type: string;
  symbol: string;
  database_entries: ReconcileEntry[];
  moomoo_entries: ReconcileEntry[];
  total_qty: number;
  total_amount: number;
}

export interface PortfolioReconcileResult {
  portfolio_id: string;
  portfolio_name: string;
  portfolio_currency: string;
  window_start: string | null;
  window_end: string | null;
  moomoo_entry_count: number;
  database_entry_count: number;
  matched_count: number;
  date_shifted: ReconcileDateShift[];
  aggregated_matches: ReconcileAggregatedMatch[];
  missing_from_database: ReconcileEntry[];
  unexpected_in_database: ReconcileEntry[];
  is_clean: boolean;
}

export interface GroupReconcileResult {
  filename: string;
  base_currency: string;
  portfolios: PortfolioReconcileResult[];
  is_clean: boolean;
}

export interface GroupTaxReport {
  financial_year: string;
  base_currency: string;
  dividends_received: number;
  interest_received: number;
  other_income_received: number;
  foreign_tax_withheld: number;
  capital_gains_short_term: number;
  capital_gains_long_term: number;
  cgt_discount_applied: number;
  total_taxable_income: number;
  portfolios: GroupPortfolioTax[];
}

// Portfolio Types
export interface Portfolio {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  currency: string;
  /** ID of the PortfolioGroup this portfolio belongs to, or null if ungrouped. */
  group_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PortfolioSummary {
  total_value:        number;
  invested_value:     number;
  total_cost:         number;
  total_gain:         number;
  total_gain_pct:     number;
  cash_balance:       number;
  total_deposited:    number;
  total_withdrawn:    number;
  net_deposited:      number;
  overall_gain:       number;
  overall_gain_pct:   number;
  ytd_return:         number;
  ytd_return_pct:     number | null;
  fy_ytd_return:      number;
  fy_ytd_return_pct:  number | null;
  fy_start_date:      string | null;
}

// Trade Types — match backend schema exactly
export type BackendTradeType = 'buy' | 'sell' | 'dividend' | 'interest' | 'other_income' | 'drp' | 'split' | 'deposit' | 'withdrawal' | 'transfer_in' | 'fx_transfer_in' | 'fx_transfer_out' | 'withholding_tax' | 'withholding_tax_refund';

// Legacy aliases kept so existing UI code that renders direction labels compiles
export type TradeDirection = 'BUY' | 'SELL';
export type TradeType = 'TRADE' | 'DIVIDEND' | 'INTEREST' | 'FEE' | 'DEPOSIT' | 'WITHDRAWAL';

export interface Trade {
  id: string;
  portfolio_id: string;
  security_id: string | null;
  /** Native trade currency symbol, e.g. 'USD', 'AUD'. */
  currency: string;
  /**
   * AUD units per 1 unit of `currency` at trade date.
   * 1 when currency === portfolio base currency (same-currency trade).
   */
  exchange_rate: number;
  trade_date: string;
  trade_type: BackendTradeType;
  quantity: number;
  price: number;
  brokerage: number;
  gst: number;
  notes: string | null;
  source: 'manual' | 'pdf_import';
  created_at: string;
  updated_at: string;
  /** Joined from securities table */
  security?: {
    id: string;
    symbol: string;
    name: string | null;
    exchange: string | null;
    currency: string;
  } | null;
}

// Cash flows report rows: trades of deposit/withdrawal/FX-transfer types. The group endpoint also
// adds the owning portfolio and the amount converted to the group's base currency.
export interface CashFlowTransaction extends Trade {
  portfolio_name?: string;
  portfolio_currency?: string;
  amount_base?: number;
}

export interface CashFlowReport {
  transactions: CashFlowTransaction[];
  summary: { total_deposited: number; total_withdrawn: number; net_deposited: number };
}

// Holding Types
export interface Holding {
  id: string;
  portfolio_id: string;
  symbol: string;
  security_name: string | null;
  exchange: string | null;
  sector: string | null;
  industry: string | null;
  country: string | null;
  investment_type: string | null;
  quantity: number;
  avg_cost: number;
  total_cost: number;
  current_price: number | null;
  market_value: number | null;
  unrealized_gain: number | null;
  unrealized_gain_pct: number | null;
  updated_at: string;
}

// Performance Types
export interface PerformancePoint {
  date: string;
  /** null = gap in chart (portfolio value non-positive, TWR undefined for that day) */
  portfolio_value: number | null;
  benchmark_sp500: number | null;
  benchmark_nasdaq: number | null;
  benchmark_asx200: number | null;
  /** Held symbols with no price at all up to this date, valued at $0 (omitted when none) */
  unpriced?: string[];
}

export type DateRange = 'YTD' | '1Y' | '2Y' | '3Y' | '5Y' | 'ALL' | 'CUSTOM';

export interface DateRangeConfig {
  range: DateRange;
  startDate?: string;
  endDate?: string;
}

// Statistics Types
export interface PortfolioStatistics {
  total_return_annualized: number;
  winning_months_pct: number;
  max_drawdown: number;
  std_dev_monthly: number;
  sharpe_ratio: number;
  sortino_ratio: number;
  beta: number;
  correlation_sp500: number;
  total_return: number;
  total_return_pct: number;
}

// Monthly Profit Types
export interface MonthlyProfit {
  year: number;
  month: number;
  month_label: string;
  profit: number;
  return_pct: number;
}

// Dividend Types
export interface Dividend {
  id: string;
  portfolio_id: string;
  symbol: string;
  security_name: string | null;
  payment_date: string;
  amount: number;
  currency: string;
  is_reinvested: boolean;
  franking_pct: number | null;
}

export interface DividendSummary {
  total_dividends: number;
  total_interest: number;
  total_income: number;
  dividends: Dividend[];
}

// Capital Gains Types
export interface CapitalGain {
  id: string;
  portfolio_id: string;
  symbol: string;
  security_name: string | null;
  buy_date: string;
  sell_date: string;
  hold_period_days: number;
  quantity: number;
  cost_base: number;
  proceeds: number;
  gross_gain: number;
  cgt_discount_applicable: boolean;
  cgt_discount_pct: number;
  net_gain: number;
  is_long_term: boolean;
}

// Diversity Types
export interface DiversityAllocation {
  name: string;
  value: number;
  pct: number;
  color?: string;
}

export interface PortfolioDiversity {
  by_sector: DiversityAllocation[];
  by_investment_type: DiversityAllocation[];
  by_country: DiversityAllocation[];
  by_market: DiversityAllocation[];
}

// Tax Types
export interface TaxReport {
  financial_year: string;
  dividends_received: number;
  interest_received: number;
  other_income_received: number;
  foreign_tax_withheld: number;
  capital_gains_short_term: number;
  capital_gains_long_term: number;
  cgt_discount_applied: number;
  total_taxable_income: number;
}

// Import Types
export interface ParsedTrade {
  symbol: string;
  security_name: string | null;
  trade_type: 'buy' | 'sell' | 'dividend' | 'interest' | 'other_income' | 'drp' | 'split';
  quantity: number;
  price: number;
  amount: number;
  brokerage: number;
  gst: number;
  trade_date: string;
  exchange: string;
  currency: string;
  /** AUD units per 1 unit of `currency`; 1 when currency === portfolio base currency. */
  exchange_rate: number;
  notes?: string;
}

export interface ImportPreview {
  filename: string;
  parsed_count: number;
  trades: ParsedTrade[];
  errors: string[];
}

// Benchmark
export interface BenchmarkToggle {
  sp500: boolean;
  nasdaq: boolean;
  asx200: boolean;
}

// Chart types
export type ChartLibrary = 'recharts' | 'echarts';

// Financial year types
export type FinancialYearType = 'jan-dec' | 'jul-jun';

// API Response types
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiError {
  message: string;
  code?: string;
  details?: unknown;
}

// Pagination
export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

// Filter types
export interface TradeFilter {
  symbol?: string;
  trade_type?: BackendTradeType;
  start_date?: string;
  end_date?: string;
}

// ── Target Portfolio Types ────────────────────────────────────
export interface TargetPortfolioItem {
  id: string;
  target_portfolio_id: string;
  user_id: string;
  symbol: string;
  exchange: string | null;
  category: string | null;
  allocation_pct: number;
  sort_order: number;
  created_at: string;
}

export interface TargetPortfolio {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  /** Capital the plan is sized for (null = not saved yet) */
  investable_amount: number | null;
  investable_currency: string;
  created_at: string;
  updated_at: string;
  items: TargetPortfolioItem[];
}

export interface TargetPortfolioGroupMember {
  id: string;
  group_id: string;
  target_portfolio_id: string;
  /** Share of the group, % */
  weight_pct: number;
  sort_order: number;
}

/** Several target portfolios, each weighted as a % of the group. */
export interface TargetPortfolioGroup {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  investable_amount: number | null;
  investable_currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  members: TargetPortfolioGroupMember[];
}

export type RebalanceBase = 'current' | 'investable';

/** What a rebalance compares against: one real portfolio, or a real portfolio group in its base currency. */
export type RebalanceComparisonRef = { portfolioId: string } | { groupId: string };

export interface TargetSource {
  target_portfolio_id: string;
  name: string;
  weight_pct: number;
  item_pct: number;
}

export type RebalanceAction = 'BUY' | 'SELL' | 'HOLD' | 'EXIT';
export type TaxTier = 'long_term' | 'short_term' | 'loss' | 'none';

export interface RebalanceRow {
  symbol: string;
  category: string | null;
  sort_order: number;
  allocation_pct: number;
  target_value: number;
  current_value: number;
  current_price: number | null;
  diff: number;
  action: RebalanceAction;
  short_term_gain: number;
  long_term_gain: number;
  tax_tier: TaxTier;
  /** Target portfolios this stock's allocation comes from (empty for EXIT rows) */
  sources?: TargetSource[];
}

export interface RebalanceTaxSummary {
  total_short_term_gain: number;
  total_long_term_gain: number;
  estimated_tax_short_term: number;
  estimated_tax_long_term: number;
  estimated_tax_total: number;
  sell_order: {
    loss_symbols: string[];
    long_term_symbols: string[];
    short_term_symbols: string[];
  };
}

export interface RebalanceResult {
  target: { kind: 'portfolio' | 'group'; id: string; name: string; is_active: boolean };
  target_portfolio: { id: string; name: string; is_active: boolean };
  comparison: { kind: 'portfolio' | 'group'; id: string; name: string; currency: string };
  portfolio: { id: string; name: string; currency: string };
  base: RebalanceBase;
  /** Value every target % is applied to, in the comparison currency */
  base_value: number;
  investable_amount: number | null;
  investable_currency: string;
  investable_fx_rate: number;
  /** Sum of all stock targets; the rest of base_value is left unallocated */
  planned_pct: number;
  total_value: number;
  cash_balance: number;
  invested_value: number;
  rows: RebalanceRow[];
  tax_summary: RebalanceTaxSummary;
}

// Expected dividend
export interface ExpectedDividend {
  symbol: string;
  security_name: string | null;
  expected_date: string;
  estimated_amount: number;
  currency: string;
  frequency: string;
}

// Upcoming dividends
export interface UpcomingDividends {
  dividends: ExpectedDividend[];
  total_estimated: number;
}
