import { createContext } from 'react';
export type ReportMode = 'original' | 'anonymous' | 'csv-original' | 'csv-anonymous' | 'html-original' | 'html-anonymous';
export const ReportContext = createContext<((mode: ReportMode) => void) | null>(null);
