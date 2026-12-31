import { availableSections, REPORT_PRESET_LABELS, REPORT_SECTION_LABELS, reportPreset, type ReportOptions, type ReportPreset, type ReportSection } from '../../../../core/logs/report/reportOptions';
import './ReportOptions.css';

const descriptions: Record<ReportPreset, string> = {
  executive: 'Recuento general y principales indicadores, sin contexto original por defecto.',
  technical: 'Diagnóstico detallado con error principal, picos, contexto y datos del formato.',
  incident: 'Cronología de intervalos observados, evidencias y prioridades de revisión sin inferir causa.',
};

export function ReportOptionsControl({ options, onChange }: { options: ReportOptions; onChange: (value: ReportOptions) => void }) {
  const toggle = (section: ReportSection, selected: boolean) => {
    const sections = availableSections(options.preset).filter(value => value === section ? selected : options.sections.includes(value));
    onChange({ preset: options.preset, sections });
  };
  return <section className="ll-report-options" aria-label="Personalizar informe">
    <div className="ll-report-preset">
      <label>Tipo de informe
        <select value={options.preset} onChange={event => {
          const value = event.target.value;
          if (value === 'executive' || value === 'technical' || value === 'incident') onChange(reportPreset(value));
        }}>
          {Object.entries(REPORT_PRESET_LABELS).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <p>{descriptions[options.preset]}</p>
    </div>
    <fieldset className="ll-report-sections">
      <legend>Secciones · Resumen obligatorio</legend>
      {availableSections(options.preset).map(section => <label key={section}><input type="checkbox" checked={options.sections.includes(section)} onChange={event => toggle(section,event.target.checked)} />{REPORT_SECTION_LABELS[section]}</label>)}
    </fieldset>
  </section>;
}
