import { createContext, useContext, useEffect, useState } from 'react';
import { getEnabledAssessmentYears } from '../services/admin/taxConfigService';

export const ASSESSMENT_YEARS = ['AY 2025-26', 'AY 2026-27', 'TY 2026-27'];

const AppContext = createContext(null);

function getInitialTheme() {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function AppProvider({ children }) {
  const enabledYears = getEnabledAssessmentYears();
  const [assessmentYear, setAssessmentYear] = useState(() =>
    enabledYears.includes('AY 2025-26') ? 'AY 2025-26' : enabledYears[0] || 'AY 2025-26'
  );
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <AppContext.Provider
      value={{
        assessmentYear,
        setAssessmentYear,
        assessmentYears: enabledYears.length ? enabledYears : ASSESSMENT_YEARS,
        theme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
