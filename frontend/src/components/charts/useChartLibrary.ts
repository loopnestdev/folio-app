import { useSettings } from '../../contexts/useSettings';

// Export the current chart library for testing
export function useChartLibrary() {
  const { chartLibrary } = useSettings();
  return chartLibrary;
}
