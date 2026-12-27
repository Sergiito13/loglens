import { useEffect, useRef } from 'react';
import { init, use as registerECharts } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, MarkLineComponent, MarkPointComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { HttpActivity } from '../../../../../core/logs/analysis/httpAccessOverview';
import { httpInterval, httpNumber, httpSeries } from '../httpAccessPresentation';

registerECharts([LineChart, GridComponent, MarkLineComponent, MarkPointComponent, TooltipComponent, CanvasRenderer]);
const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' });
const day = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 });
const DAY_MS = 86_400_000;

function activityPeak(activity: HttpActivity) {
  return activity.bins.reduce<number>((best, bin, index) =>
    bin.counts['5xx'] > (activity.bins[best]?.counts['5xx'] ?? 0) ? index : best, -1);
}

function HttpActivityChart({ activity, peak, stacked }: { activity: HttpActivity; peak: number; stacked: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const chart = init(element);
    const multipleDays = Math.floor(activity.bins[0].time / DAY_MS) !== Math.floor(activity.bins[activity.bins.length - 1].time / DAY_MS);
    const pointLabel = (index: number) => {
      const t = activity.bins[index].time;
      const clock = activity.stepMs < 60_000 ? time.format(t) : time.format(t).slice(0, 5);
      return multipleDays ? day.format(t) + ' ' + clock : clock;
    };

    chart.setOption({
      animation: false,
      grid: { top: 16, left: 48, right: 12, bottom: 36 },
      tooltip: {
        trigger: 'axis', confine: true, backgroundColor: '#171634', borderColor: '#54436e',
        textStyle: { color: '#f0e9fb' },
        axisPointer: { type: 'line', label: { show: false } },
        valueFormatter: (value: unknown) => typeof value === 'number' ? httpNumber.format(value) : '—',
      },
      xAxis: {
        type: 'category', data: activity.bins.map((_, i) => pointLabel(i)), boundaryGap: activity.bins.length === 1,
        axisLabel: { color: '#aab8d7', fontSize: 10, hideOverlap: true, margin: 12 },
        axisLine: { lineStyle: { color: '#48456a' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value', minInterval: 1,
        axisLabel: { color: '#aab8d7', fontSize: 10, formatter: (value: number) => compact.format(value) },
        splitLine: { lineStyle: { color: 'rgba(144,132,195,.30)', type: 'dashed' } },
      },
      series: httpSeries.filter(({ id }) => id !== '1xx' || activity.bins.some((bin) => bin.counts[id] > 0))
        .map(({ id, color }) => ({
          type: 'line', name: id, ...(stacked ? { stack: 'peticiones' } : {}), smooth: false, symbol: 'circle',
          showSymbol: activity.bins.length === 1, symbolSize: 7,
          areaStyle: { opacity: stacked ? (id === '2xx' ? .34 : .25) : .13 }, lineStyle: { width: 2, color },
          itemStyle: { color }, data: activity.bins.map((bin) => bin.counts[id]),
          ...(id === '5xx' && peak >= 0 ? { markLine: {
            symbol: 'none', label: { show: false }, silent: true,
            lineStyle: { color, opacity: .8, type: 'dashed' },
            data: [{ xAxis: peak }],
          }, markPoint: {
            symbol: 'circle', symbolSize: 11, silent: true, label: { show: false },
            itemStyle: { color, borderColor: '#fbe5f0', borderWidth: 2 },
            data: [{ coord: [peak, stacked ? Object.values(activity.bins[peak].counts).reduce((sum, count) => sum + count, 0) : activity.bins[peak].counts[id]] }],
          } } : {}),
        })),
    });

    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => { observer.disconnect(); chart.dispose(); };
  }, [activity, peak, stacked]);

  return <div ref={ref} className="ll-http-chart" role="img"
    aria-label={stacked ? "Gráfico de áreas apiladas por familia HTTP en UTC" : "Evolución de respuestas por familia HTTP en UTC"} />;
}

export function HttpAccessActivityPanel({ activity, onOpenPeak, stacked = true }: {
  activity: HttpActivity | null;
  onOpenPeak: (line: number, trigger: HTMLButtonElement, start: number, end: number) => void;
  stacked?: boolean;
}) {
  const index = activity ? activityPeak(activity) : -1;
  const peak = activity?.bins[index];
  const firstLine = peak?.first5xxLine;
  const series = activity ? httpSeries.filter(({ id }) => id !== '1xx' || activity.bins.some((b) => b.counts[id] > 0)) : [];

  return (
    <section className="ll-dash-panel ll-http-panel" aria-labelledby="ll-http-activity">
      <div className="ll-dash-panel-heading ll-http-panel-heading"><div>
        <h2 id="ll-http-activity">Actividad HTTP</h2>
        <p>{activity ? 'Peticiones por intervalo de ' + httpInterval(activity.stepMs) + ' · UTC' : 'Peticiones por intervalo · UTC'}</p>
      </div>
      {peak && firstLine != null && <button className="ll-http-pill ll-http-peak" type="button"
        title={stacked ? "Abrir el primer 5xx del pico en el editor" : "Abrir los errores del intervalo en el editor"}
        aria-label={'Pico 5xx a las ' + time.format(peak.time) + ' UTC: ' + peak.counts['5xx'] + ' respuestas. Abrir en el editor.'}
        onClick={(event) => onOpenPeak(firstLine, event.currentTarget, peak.time, peak.time + activity!.stepMs - 1)}>
        <span aria-hidden="true">●</span> {stacked ? "5xx · pico a las" : httpNumber.format(peak.counts["5xx"]) + " respuestas 5xx ·"} {time.format(peak.time)}
      </button>}
      </div>
      {!activity ? <p className="ll-dash-muted">No hay peticiones con una fecha interpretable.</p> : (
        <>
          <HttpActivityChart activity={activity} peak={index} stacked={stacked} />
          <ul className="ll-http-chart-legend" aria-label="Familias de respuestas">
            {series.map(({ id, color }) => <li key={id}><i style={{ backgroundColor: color }} aria-hidden="true" />{id}</li>)}
          </ul>
          <details className="ll-http-chart-data">
            <summary>Ver datos del gráfico</summary>
            <ul>{activity.bins.map((bin) => <li key={bin.time}>
              <time dateTime={new Date(bin.time).toISOString()}>{day.format(bin.time)} {time.format(bin.time)} UTC</time>
              <span>{series.map(({ id }) => id + ': ' + httpNumber.format(bin.counts[id])).join(' · ')}</span>
            </li>)}</ul>
          </details>
        </>
      )}
    </section>
  );
}
