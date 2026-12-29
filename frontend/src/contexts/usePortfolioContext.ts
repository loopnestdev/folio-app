import { createContext, useContext } from 'react';
import type { Portfolio } from '../types';

export interface PortfolioContextValue {
  activePortfolio: Portfolio | null;
  setActivePortfolio: (portfolio: Portfolio | null) => void;
  portfolios: Portfolio[];
  setPortfolios: (portfolios: Portfolio[]) => void;
}

export const PortfolioContext = createContext<PortfolioContextValue | null>(null);

export const PORTFOLIO_STORAGE_KEY = 'folio_active_portfolio_id';

export function usePortfolioContext(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) throw new Error('usePortfolioContext must be used within PortfolioProvider');
  return ctx;
}
