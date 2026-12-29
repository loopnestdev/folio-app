import { useState, type ReactNode } from 'react';
import type { Portfolio } from '../types';
import { PortfolioContext, PORTFOLIO_STORAGE_KEY as STORAGE_KEY } from './usePortfolioContext';

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [activePortfolio, setActivePortfolioState] = useState<Portfolio | null>(null);
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);

  // Restore active portfolio from localStorage whenever the portfolio list changes
  // (adjusting state during render, rather than in an effect, avoids a cascading extra render)
  const [syncedPortfolios, setSyncedPortfolios] = useState(portfolios);
  if (portfolios !== syncedPortfolios) {
    setSyncedPortfolios(portfolios);
    const savedId = localStorage.getItem(STORAGE_KEY);
    if (savedId && portfolios.length > 0) {
      const found = portfolios.find((p) => p.id === savedId);
      if (found) setActivePortfolioState(found);
    }
  }

  const setActivePortfolio = (portfolio: Portfolio | null) => {
    setActivePortfolioState(portfolio);
    if (portfolio) {
      localStorage.setItem(STORAGE_KEY, portfolio.id);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  return (
    <PortfolioContext.Provider
      value={{ activePortfolio, setActivePortfolio, portfolios, setPortfolios }}
    >
      {children}
    </PortfolioContext.Provider>
  );
}
