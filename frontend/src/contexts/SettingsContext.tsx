import { useState, useEffect, type ReactNode } from 'react';
import type { ChartLibrary, FinancialYearType } from '../types';
import { useAuth } from './useAuth';
import { SettingsContext } from './useSettings';
import { api } from '../lib/api';

const STORAGE_KEY_CHART = 'folio_chart_library';
const STORAGE_KEY_FY = 'folio_financial_year';

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();

  const [chartLibrary, setChartLibraryState] = useState<ChartLibrary>(
    () => (localStorage.getItem(STORAGE_KEY_CHART) as ChartLibrary) || 'recharts',
  );

  const [financialYear, setFinancialYearState] = useState<FinancialYearType>(
    () => (localStorage.getItem(STORAGE_KEY_FY) as FinancialYearType) || 'jul-jun',
  );

  // Sync state from the profile when it loads (adjusting state during render, rather than in an
  // effect, avoids a cascading extra render); the localStorage mirror is written in an effect
  const [syncedProfile, setSyncedProfile] = useState<typeof profile>(null);
  if (profile !== syncedProfile) {
    setSyncedProfile(profile);
    if (profile) {
      if (profile.chart_library) setChartLibraryState(profile.chart_library);
      if (profile.financial_year) setFinancialYearState(profile.financial_year);
    }
  }
  useEffect(() => {
    if (profile) {
      if (profile.chart_library) localStorage.setItem(STORAGE_KEY_CHART, profile.chart_library);
      if (profile.financial_year) localStorage.setItem(STORAGE_KEY_FY, profile.financial_year);
    }
  }, [profile]);

  const setChartLibrary = async (library: ChartLibrary) => {
    setChartLibraryState(library);
    localStorage.setItem(STORAGE_KEY_CHART, library);
    try {
      await api.patch('/api/auth/profile', { chart_library: library });
    } catch (err) {
      console.error('Failed to persist chart library preference:', err);
    }
  };

  const setFinancialYear = async (fy: FinancialYearType) => {
    setFinancialYearState(fy);
    localStorage.setItem(STORAGE_KEY_FY, fy);
    try {
      await api.patch('/api/auth/profile', { financial_year: fy });
    } catch (err) {
      console.error('Failed to persist financial year preference:', err);
    }
  };

  return (
    <SettingsContext.Provider value={{ chartLibrary, setChartLibrary, financialYear, setFinancialYear }}>
      {children}
    </SettingsContext.Provider>
  );
}
