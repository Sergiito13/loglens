import { useCallback, useState } from 'react';

import type { DashboardProps } from '../../types';

import { DashboardHeader } from '../../components/DashboardHeader';

import { DashboardLayout } from '../../components/DashboardLayout';

import { formatFileSize } from '../../../../core/utils/formatFileSize';

import { LogExplorer } from '../../../explorer/LogExplorer';

import { NginxErrorMetrics } from './components/NginxErrorMetrics';

import { NginxErrorTimeline } from './components/NginxErrorTimeline';

import { NginxSeverityChart } from './components/NginxSeverityChart';

import { NginxInsights } from './components/NginxInsights';
import type { NginxBackendFilter } from '../../../../core/logs/analysis/nginxBackends';
import type { NginxRouteSummary } from '../../../../core/logs/analysis/nginxRoutes';
import type { NginxProblemSummary } from '../../../../core/logs/analysis/nginxProblemPatterns';

import { NginxErrorTable } from './components/NginxErrorTable';
import { createErrorPeakRange, type TableTimeRange } from '../../../../core/logs/processing/tableTimeRange';
import type { TimelineErrorPeak } from '../../../../core/logs/aggregation/temporalView';

import './NginxErrorDashboard.css';

/* ==========================================================
   FORMATTERS
========================================================== */

const formatter = new Intl.NumberFormat('es-ES');

/* ==========================================================
   COMPONENT
========================================================== */

export function NginxErrorDashboard({ file, result, session, onNewFile }: DashboardProps) {
  /* ========================================================
     SHARED SEVERITY FILTERS
  ======================================================== */

  const [selectedSeverities, setSelectedSeverities] = useState<string[]>([]);
  const [consoleProblem, setConsoleProblem] = useState<NginxProblemSummary | null>(null);

  /* ========================================================
     TOGGLE SEVERITY
  ======================================================== */

  const toggleSeverity = useCallback((severity: string) => {
    setSelectedSeverities((current) =>
      current.includes(severity)
        ? current.filter((item) => item !== severity)
        : [...current, severity],
    );
  }, []);

  /* ========================================================
     SELECT SEVERITY
  ======================================================== */

  const selectSeverity = useCallback((severity: string) => {
    setSelectedSeverities([severity]);
  }, []);

  /* ========================================================
     RESET FILTERS
  ======================================================== */

  const clearSeverityFilters = useCallback(() => {
    setSelectedSeverities([]);
  }, []);

  /* ========================================================
     RENDER
  ======================================================== */

  const [routeView, setRouteView] = useState<{ route: NginxRouteSummary; trigger: HTMLButtonElement | null } | null>(null);
  const [backendView, setBackendView] = useState<{ filter: NginxBackendFilter & { count: number }; trigger: HTMLButtonElement } | null>(null);
  const [criticalTrigger, setCriticalTrigger] = useState<HTMLButtonElement | null>(null);
  const [targetLine, setTargetLine] = useState<number | null>(null);
  const [tableRange, setTableRange] = useState<TableTimeRange | null>(null);
  const [tableSearch, setTableSearch] = useState('');

  const [peakRecords, setPeakRecords] = useState<{
    problem: { id: string; count: number; firstSeen: null; lastSeen: null };
    range: TableTimeRange;
    trigger: HTMLButtonElement;
  } | null>(null);

  function focusRecords() {
    const section = document.getElementById('ll-nginx-records');
    document.getElementById('ll-nginx-records-title')?.focus({ preventScroll: true });
    section?.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function showPeak(peak: TimelineErrorPeak) {
    setTableRange(createErrorPeakRange(peak.start, peak.end));
    focusRecords();
  }

  function showSeverityRecords(levels: string[]) {
    setSelectedSeverities(levels);
    setTableRange(null);
    setTableSearch('');
    focusRecords();
  }

  if (consoleProblem) {
    return (
      <LogExplorer
        file={file}
        formatId={result.format}
        format={result.detection.name ?? result.format}
        problem={consoleProblem}
        totalRecords={result.parsedLines}
        onBack={() => setConsoleProblem(null)}
      />
    );
  }

  return (
    <>
      <DashboardLayout>
        {/* HEADER */}

        <DashboardHeader onNewFile={onNewFile} />

        {/* FILE INFORMATION */}

        <section className="ll-dash-intro">
          <div>
            <p className="ll-dash-eyebrow">ANÁLISIS COMPLETADO</p>

            <h1>Nginx Error Log</h1>

            <p>Diagnóstico de errores, advertencias y eventos del servidor.</p>
          </div>

          <div className="ll-dash-file">
            <strong>{file.name}</strong>

            <span>
              {formatFileSize(file.size)}
              {' · '}
              {result.detection.name ?? 'Nginx Error Log'}
            </span>

            <span>{formatter.format(result.invalidLines)} líneas sin interpretar</span>
          </div>
        </section>

        {/* METRICS */}

        <NginxErrorMetrics result={result} />

        {/* CHARTS */}

        <section className="ll-dash-visuals" aria-label="Gráficos de análisis">
          {/* FULL FILE TEMPORAL ANALYSIS */}

          <NginxErrorTimeline temporal={result.temporal} onShowPeak={showPeak} session={session}
            onOpenPeakRecords={(row, range, trigger) => setPeakRecords({
              problem: { id: row.id, count: row.current, firstSeen: null, lastSeen: null },
              range,
              trigger,
            })} />

          {/* SEVERITY DISTRIBUTION */}

          <NginxSeverityChart
            result={result}
            selectedSeverities={selectedSeverities}
            onToggleSeverity={toggleSeverity}
            onClearFilters={clearSeverityFilters}
            onShowRecords={showSeverityRecords}
            onOpenCritical={(line, trigger) => { setCriticalTrigger(trigger); setTargetLine(line); }}
            onOpenBackend={(level, backend, count, trigger) => setBackendView({ filter: { level, backend, count }, trigger })}
          />
        </section>

        {/* FREQUENT ERRORS — FULL FILE */}

        <NginxInsights result={result} onExploreProblem={setConsoleProblem} onExploreRoute={(route, trigger) => setRouteView({ route, trigger })} />

        {/* LOG EXPLORER */}

        <NginxErrorTable
            session={session}
            file={file}
            onOpenInEditor={(_, line) => setTargetLine(line)}
          result={result}
          search={tableSearch}
          onChangeSearch={setTableSearch}
          range={tableRange}
          onChangeRange={setTableRange}
          selectedSeverities={selectedSeverities}
          onSelectSeverity={selectSeverity}
          onClearSeverityFilters={clearSeverityFilters}
        />
      </DashboardLayout>
      {peakRecords && (
        <LogExplorer
          file={file}
          formatId={result.format}
          format={result.detection.name ?? result.format}
          problem={peakRecords.problem}
          peakRange={peakRecords.range}
          totalRecords={result.parsedLines}
          onBack={() => {
            setPeakRecords(null);
            requestAnimationFrame(() => peakRecords.trigger.focus({ preventScroll: true }));
          }}
        />
      )}
      {routeView && (
        <LogExplorer
          file={file}
          formatId={result.format}
          format={result.detection.name ?? result.format}
          problem={null}
          route={routeView.route}
          totalRecords={result.parsedLines}
          onBack={() => {
            setRouteView(null);
            requestAnimationFrame(() => routeView.trigger?.focus({ preventScroll: true }));
          }}
        />
      )}
      {backendView && <LogExplorer file={file} formatId={result.format} format={result.detection.name ?? result.format}
        problem={null} backend={backendView.filter} totalRecords={result.parsedLines}
        onBack={() => {
          setBackendView(null);
          requestAnimationFrame(() => backendView.trigger.focus({ preventScroll: true }));
        }}
      />}
      {targetLine !== null && <LogExplorer file={file} formatId={result.format} format={result.detection.name ?? result.format} problem={null} initialLine={targetLine} totalRecords={result.parsedLines} onBack={() => { setTargetLine(null); setCriticalTrigger(null); requestAnimationFrame(() => criticalTrigger?.focus({ preventScroll: true })); }} />}
    </>
  );
}
