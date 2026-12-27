import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LogExplorer } from '../../../explorer/LogExplorer';
import { DashboardScreen } from '../../DashboardScreen';
import type { DashboardProps } from '../../types';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { rabbitmqSample } from '../../../../core/logs/parsers/fixtures/rabbitmqJsonFixture';

it('renders RabbitMQ dashboard and common report through DashboardScreen', async () => {
  const file = new File([rabbitmqSample], 'rabbitmq.log');
  const result = await processLogFile(file);
  const html = renderToStaticMarkup(<DashboardScreen file={file} result={result} session={{} as DashboardProps['session']} onNewFile={()=>{}} />);
  for (const label of ['RabbitMQ / JSON log','Dominios','Procesos Erlang','rabbitmq.connection','rabbitmq.channel','UTC','Línea 5','Generar informe']) expect(html).toContain(label);
});

it('exposes native filters in the actual explorer entry point', () => {
  const file = new File([rabbitmqSample], 'rabbitmq.log');
  const html = renderToStaticMarkup(<LogExplorer file={file} formatId="rabbitmq-json" format="RabbitMQ" problem={null} totalRecords={6}
    initialFilters={{rabbitDomain:'rabbitmq.connection'}} onBack={()=>{}} />);
  for (const label of ['Dominio RabbitMQ exacto','PID Erlang exacto','Filtrar nivel rabbitmq','value="rabbitmq.connection"']) expect(html).toContain(label);
});
