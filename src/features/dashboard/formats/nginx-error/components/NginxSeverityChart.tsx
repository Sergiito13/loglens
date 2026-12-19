import { useEffect, useId, useMemo, useRef, useState } from 'react';

import * as echarts from 'echarts/core';

import { PieChart } from 'echarts/charts';

import { TooltipComponent } from 'echarts/components';

import { CanvasRenderer } from 'echarts/renderers';

import type { LogProcessingResult } from '../../../../../core/logs/processing/types';

import { isNginxCriticalLevel } from '../../../../../core/logs/aggregation/nginxSeverity';
import { NginxSeverityActivity } from './NginxSeverityActivity';
import { formatLogClock } from './nginxSeverityClock';

echarts.use([PieChart, TooltipComponent, CanvasRenderer]);

/* ==========================================================
   TYPES
========================================================== */

interface NginxSeverityChartProps {
  result: LogProcessingResult;

  selectedSeverities: readonly string[];

  onToggleSeverity: (severity: string) => void;

  onClearFilters: () => void;
  onShowRecords: (severity: string, trigger: HTMLButtonElement) => void;
  onOpenCritical: (line: number, trigger: HTMLButtonElement) => void;
  onOpenBackend: (level: string, backend: string, count: number, trigger: HTMLButtonElement) => void;
}

type ViewMode = 'distribution' | 'details';

/* ==========================================================
   SEVERITY CONFIGURATION
========================================================== */

const severityLevels = [
  {
    id: 'error',
    name: 'ERROR',
    color: '#ee258f',
  },
  {
    id: 'warn',
    name: 'WARN',
    color: '#ff9850',
  },
  {
    id: 'crit',
    name: 'CRIT',
    color: '#b24bff',
  },
  {
    id: 'alert',
    name: 'ALERT',
    color: '#9747e9',
  },
  {
    id: 'emerg',
    name: 'EMERG',
    color: '#7835c9',
  },
  {
    id: 'notice',
    name: 'NOTICE',
    color: '#ffc448',
  },
  {
    id: 'info',
    name: 'INFO',
    color: '#ffdb75',
  },
  {
    id: 'debug',
    name: 'DEBUG',
    color: '#b9a5dc',
  },
] as const;

/* ==========================================================
   FORMATTERS
========================================================== */

const numberFormatter = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });

const percentageFormatter = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/* ==========================================================
   COMPONENT
========================================================== */

export function NginxSeverityChart({
  result,
  selectedSeverities,
  onToggleSeverity,
  onClearFilters,
  onShowRecords,
  onOpenCritical,
  onOpenBackend,
}: NginxSeverityChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  const chartInstance = useRef<ReturnType<typeof echarts.init> | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('distribution');
  const [openLevel, setOpenLevel] = useState<string | null>(null);
  const detailsId = useId();
  const activity = result.nginxSeverity;
  const latestCritical = activity?.latestCritical[0];

  /* ========================================================
     SEVERITY DATA
  ======================================================== */

  const severityData = useMemo(() => {
    return severityLevels
      .map((level) => ({
        ...level,
        value: result.levelCounts[level.id] ?? 0,
      }))
      .filter((level) => level.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [result.levelCounts]);

  /* ========================================================
     SELECTED SEVERITIES
  ======================================================== */

  const criticalLevels = severityData.filter((level) => isNginxCriticalLevel(level.id));
  const criticalTotal = criticalLevels.reduce((sum, level) => sum + level.value, 0);

  const selectedSet = useMemo(() => new Set(selectedSeverities), [selectedSeverities]);

  const hasFilters = selectedSeverities.length > 0;

  /* ========================================================
     SELECTED EVENT COUNT
  ======================================================== */

  const selectedTotal = useMemo(() => {
    if (!hasFilters) {
      return result.parsedLines;
    }

    return selectedSeverities.reduce(
      (total, severity) => total + (result.levelCounts[severity] ?? 0),
      0,
    );
  }, [hasFilters, result.levelCounts, result.parsedLines, selectedSeverities]);

  const selectedPercentage =
    result.parsedLines > 0 ? (selectedTotal / result.parsedLines) * 100 : 0;

  /* ========================================================
     INITIALIZE ECHARTS
  ======================================================== */

  useEffect(() => {
    const element = chartRef.current;

    if (!element || severityData.length === 0 || viewMode !== 'distribution') {
      return;
    }

    const chart = echarts.init(element, undefined, {
      renderer: 'canvas',
    });

    chartInstance.current = chart;

    chart.setOption({
      backgroundColor: 'transparent',

      animation: true,
      animationDuration: 350,
      animationEasing: 'cubicOut',

      tooltip: {
        trigger: 'item',
        confine: true,

        backgroundColor: '#151b39',

        borderColor: '#41466f',
        borderWidth: 1,

        padding: [10, 14],

        textStyle: {
          color: '#f6f7ff',
          fontSize: 12,
        },

        formatter: '{b}: {c} ({d}%)',
      },

      series: [
        {
          name: 'Severidades',

          type: 'pie',

          radius: ['62%', '83%'],

          center: ['50%', '50%'],

          clockwise: true,

          startAngle: 90,

          selectedMode: false,

          stillShowZeroSum: false,

          label: {
            show: false,
          },

          labelLine: {
            show: false,
          },

          itemStyle: {
            borderColor: '#0a102d',
            borderWidth: 2,
            borderRadius: 3,
          },

          emphasis: {
            scale: true,
            scaleSize: 4,
          },

          data: severityData.map((level) => ({
            name: level.name,
            value: level.value,

            itemStyle: {
              color: level.color,
            },
          })),
        },
      ],
    });

    /* ======================================================
       CLICK ON DONUT SEGMENT
    ====================================================== */

    chart.on('click', (params) => {
      if (typeof params.name !== 'string') {
        return;
      }

      const severity = severityData.find((level) => level.name === params.name);

      if (severity) {
        onToggleSeverity(severity.id);
      }
    });

    /* ======================================================
       RESIZE
    ====================================================== */

    const observer = new ResizeObserver(() => {
      chart.resize();
    });

    observer.observe(element);

    return () => {
      observer.disconnect();

      chart.dispose();

      chartInstance.current = null;
    };
  }, [severityData, onToggleSeverity, viewMode]);

  /* ========================================================
     UPDATE SELECTED SEGMENTS
  ======================================================== */

  useEffect(() => {
    const chart = chartInstance.current;

    if (!chart || viewMode !== 'distribution') {
      return;
    }

    chart.setOption({
      series: [
        {
          data: severityData.map((level) => {
            const isSelected = selectedSet.has(level.id);

            const isMuted = hasFilters && !isSelected;

            return {
              name: level.name,

              value: level.value,

              itemStyle: {
                color: level.color,

                opacity: isMuted ? 0.2 : 1,
              },
            };
          }),
        },
      ],
    });
  }, [severityData, selectedSet, hasFilters, viewMode]);

  /* ========================================================
     RENDER
  ======================================================== */

  return (
    <article className="ll-dash-panel ll-dash-panel--levels">
      {/* HEADER */}

      <div className="ll-dash-panel-heading ll-nginx-severity-header">
        <div>
          <h2>Distribución por severidad</h2>

          <p>
            Eventos del archivo completo ({numberFormatter.format(result.parsedLines)} registros)
          </p>
        </div>
      </div>

      {/* TOOLBAR */}

      <div className="ll-nginx-severity-toolbar">
        <div
          className="ll-nginx-severity-tabs"
          role="group"
          aria-label="Visualización de severidades"
        >
          <button
            type="button"
            className={`ll-nginx-severity-tab ${viewMode === 'distribution' ? 'is-active' : ''}`}
            aria-pressed={viewMode === 'distribution'}
            onClick={() => setViewMode('distribution')}
          >
            Distribución
          </button>

          <button
            type="button"
            className={`ll-nginx-severity-tab ${viewMode === 'details' ? 'is-active' : ''}`}
            aria-pressed={viewMode === 'details'}
            onClick={() => setViewMode('details')}
          >
            Detalle
          </button>
        </div>

        <button
          type="button"
          className="ll-nginx-severity-reset"
          disabled={!hasFilters}
          onClick={onClearFilters}
        >
          Restablecer filtros
        </button>
      </div>

      {/* EMPTY STATE */}

      {severityData.length === 0 ? (
        <p className="ll-dash-muted">No se encontraron eventos válidos.</p>
      ) : (
        <>
          {/* DISTRIBUTION VIEW */}

          {viewMode === 'distribution' && (
            <div className="ll-nginx-severity-distribution">
              <div className="ll-nginx-severity-layout">
                {/* DONUT */}

                <div className="ll-nginx-severity-donut">
                  <div
                    ref={chartRef}
                    className="ll-nginx-severity-canvas"
                    role="img"
                    aria-label="Gráfico interactivo de distribución por severidad"
                  />

                  {/* DYNAMIC CENTER */}

                  <div className="ll-nginx-severity-center">
                    <strong>{numberFormatter.format(selectedTotal)}</strong>

                    <span>
                      {hasFilters
                        ? selectedSeverities.length === 1
                          ? selectedSeverities[0].toUpperCase()
                          : `${selectedSeverities.length} seleccionadas`
                        : 'Registros válidos'}
                    </span>

                    {hasFilters && (
                      <small>{percentageFormatter.format(selectedPercentage)} %</small>
                    )}
                  </div>
                </div>

                {/* INTERACTIVE LEGEND */}

                <div className="ll-nginx-severity-legend">
                  <div className="ll-nginx-severity-columns">
                    <span>SEVERIDAD</span>
                    <span>EVENTOS</span>
                    <span>%</span>
                  </div>

                  {severityData.map((level) => {
                    const percentage =
                      result.parsedLines > 0 ? (level.value / result.parsedLines) * 100 : 0;

                    const isSelected = selectedSet.has(level.id);

                    const isMuted = hasFilters && !isSelected;

                    return (
                      <button
                        key={level.id}
                        type="button"
                        className={`ll-nginx-severity-item ${
                          isSelected ? 'is-selected' : ''
                        } ${isMuted ? 'is-muted' : ''}`}
                        aria-pressed={isSelected}
                        onClick={() => onToggleSeverity(level.id)}
                      >
                        <span className="ll-nginx-severity-name">
                          <span
                            className="ll-nginx-severity-dot"
                            style={{
                              backgroundColor: level.color,
                            }}
                          />

                          {level.name}
                        </span>

                        <strong>{numberFormatter.format(level.value)}</strong>

                        <small>{percentageFormatter.format(percentage)}%</small>

                        <span
                          className={`ll-nginx-severity-check ${isSelected ? 'is-checked' : ''}`}
                          aria-hidden="true"
                        >
                          {isSelected ? '✓' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {latestCritical && (
                <section className="ll-nginx-severity-preview" aria-label="Último crítico">
                  <div className="ll-nginx-severity-preview-heading"><h3>Último crítico</h3></div>
                  <div className="ll-nginx-critical-row">
                    <span className="ll-nginx-severity-preview-level">{latestCritical.level.toUpperCase()}</span>
                    <span className="ll-nginx-severity-preview-time">{formatLogClock(latestCritical.time, true)}</span>
                    <span className="ll-nginx-severity-preview-message" title={latestCritical.message}>
                      {latestCritical.message.startsWith('SSL_do_handshake() failed') ? 'Fallo en el handshake SSL' : latestCritical.message.split(/, (?:client|server|request|upstream|host|referrer): /, 1)[0]}
                    </span>
                    <button type="button" className="ll-nginx-critical-open"
                      title="Abrir el último crítico en el editor"
                      aria-label="Abrir el último crítico en el editor"
                      onClick={(event) => onOpenCritical(latestCritical.line, event.currentTarget)}>
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M9 12l-2 2 2 2m6-4 2 2-2 2" />
                      </svg>
                    </button>
                  </div>
                  <button type="button" className="ll-nginx-critical-all"
                    title={`${numberFormatter.format(criticalTotal)} registros críticos`}
                    onClick={(event) => onShowRecords('critical', event.currentTarget)}>
                    Ver todos los críticos <span aria-hidden="true">→</span>
                  </button>
                </section>
              )}
            </div>
          )}

          {/* DETAILS VIEW */}

          {viewMode === 'details' && (
            <div className="ll-nginx-severity-breakdown">
              {severityData.map((level) => {
                const percentage =
                  result.parsedLines > 0 ? (level.value / result.parsedLines) * 100 : 0;

                const isOpen = openLevel === level.id;
                const details = activity?.levels[level.id];
                const panelId = `${detailsId}-${level.id}`;

                return (
                  <div
                    key={level.id}
                    className={`ll-nginx-breakdown-card ${isOpen ? 'is-open' : ''}`}
                  >
                    <button
                      type="button"
                      className="ll-nginx-breakdown-item"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenLevel(isOpen ? null : level.id)}
                    >
                      <span className="ll-nginx-breakdown-heading">
                        <span>
                          <i
                            style={{
                              backgroundColor: level.color,
                            }}
                          />

                          {level.name}
                        </span>

                        <span>
                          {numberFormatter.format(level.value)}
                          {' · '}
                          {percentageFormatter.format(percentage)} %
                          <span className="ll-nginx-severity-chevron" aria-hidden="true" />
                        </span>
                      </span>

                      <span className="ll-nginx-breakdown-track">
                        <span
                          style={{
                            width: `${percentage}%`,
                            backgroundColor: level.color,
                          }}
                        />
                      </span>
                    </button>
                    <div id={panelId} className="ll-nginx-severity-expanded" hidden={!isOpen}>
                      {isOpen && (
                        <>
                          {activity && details ? (
                            <NginxSeverityActivity
                              analysis={activity}
                              details={details}
                              onOpenBackend={(backend, count, trigger) => onOpenBackend(level.id, backend, count, trigger)}
                            />
                          ) : (
                            <p className="ll-dash-muted">
                              No hay información temporal para este nivel.
                            </p>
                          )}
                          <button
                            type="button"
                            className="ll-nginx-severity-open"
                            title="Muestra todos los registros de este nivel del archivo"
                            onClick={(event) => onShowRecords(level.id, event.currentTarget)}
                          >
                            Ver{' '}
                            {level.value === 1
                              ? 'el registro'
                              : `los ${numberFormatter.format(level.value)} registros`}
                            <span aria-hidden="true"> →</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ACTIVE FILTERS */}

          <div className="ll-nginx-filter-footer">
            {hasFilters ? (
              <>
                <span className="ll-nginx-filter-label">Filtros activos:</span>

                <div className="ll-nginx-filter-chips">
                  {selectedSeverities.map((severity) => (
                    <button
                      key={severity}
                      type="button"
                      className="ll-nginx-filter-chip"
                      aria-label={`Quitar filtro ${severity}`}
                      onClick={() => onToggleSeverity(severity)}
                    >
                      {severity.toUpperCase()}

                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>

                <span className="ll-nginx-filter-summary">
                  {numberFormatter.format(selectedTotal)} eventos (
                  {percentageFormatter.format(selectedPercentage)}
                  %)
                </span>
              </>
            ) : (
              <span className="ll-nginx-filter-hint">
                {viewMode === 'details'
                  ? 'Abre una severidad para ver sus fechas y los backends mencionados.'
                  : 'Selecciona una o varias severidades para resaltarlas en el gráfico.'}
              </span>
            )}
          </div>
        </>
      )}
    </article>
  );
}
