import { createContext } from 'react';
export const ReportContext = createContext<(() => void) | null>(null);

