import { createContext } from 'react';
export type ReportMode = 'original' | 'anonymous';
export const ReportContext = createContext<((mode: ReportMode) => void) | null>(null);
