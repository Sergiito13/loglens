export const REPORT_PRESET_LABELS = {
  executive: 'Ejecutivo breve',
  technical: 'Técnico detallado',
  incident: 'Incidentes',
} as const;
export type ReportPreset = keyof typeof REPORT_PRESET_LABELS;

export const REPORT_SECTION_LABELS = {
  levels: 'Niveles y estados',
  mainError: 'Error principal',
  peaks: 'Picos de errores',
  timeline: 'Cronología de intervalos',
  context: 'Contexto y líneas físicas',
  details: 'Indicadores del formato',
  priorities: 'Prioridades de revisión',
} as const;
export type ReportSection = keyof typeof REPORT_SECTION_LABELS;
export type ReportOptions = { preset: ReportPreset; sections: ReportSection[] };
const defaults: Record<ReportPreset, readonly ReportSection[]> = {
  executive: ['levels', 'mainError', 'details'],
  technical: ['levels', 'mainError', 'peaks', 'context', 'details'],
  incident: ['levels', 'mainError', 'timeline', 'context', 'details', 'priorities'],
};
const sectionOrder = Object.keys(REPORT_SECTION_LABELS) as ReportSection[];

export function reportPreset(preset: ReportPreset): ReportOptions {
  return { preset, sections: [...defaults[preset]] };
}
export function availableSections(preset: ReportPreset): ReportSection[] {
  return sectionOrder.filter(section => preset === 'incident' || (section !== 'timeline' && section !== 'priorities'));
}
export function normalizeReportOptions(value: unknown): ReportOptions {
  if (!value || typeof value !== 'object') return reportPreset('technical');
  const row = value as Partial<ReportOptions>;
  const preset = row.preset === 'executive' || row.preset === 'incident' ? row.preset : 'technical';
  const selected = row.sections;
  if (!Array.isArray(selected)) return reportPreset(preset);
  return { preset, sections: availableSections(preset).filter(section => selected.includes(section)) };
}
