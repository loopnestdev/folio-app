import { createContext, useContext } from 'react';
import type { ChartLibrary, FinancialYearType } from '../types';

export interface SettingsContextValue {
  chartLibrary: ChartLibrary;
  setChartLibrary: (library: ChartLibrary) => Promise<void>;
  financialYear: FinancialYearType;
  setFinancialYear: (fy: FinancialYearType) => Promise<void>;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
