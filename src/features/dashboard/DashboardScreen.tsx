import { CloudflareHttpDashboard } from './formats/cloudflare-http/CloudflareHttpDashboard';
import { CLOUDFLARE_HTTP_FORMAT } from '../../core/logs/parsers/cloudflareHttp.parser';
import { DockerComposeDashboard } from './formats/docker-compose/DockerComposeDashboard';
import { HttpAccessDashboard } from './formats/http-access/HttpAccessDashboard';
import { LaravelDashboard } from './formats/laravel/LaravelDashboard';
import { SpringBootDashboard } from './formats/spring-boot/SpringBootDashboard';
import { SPRING_BOOT_FORMAT } from '../../core/logs/parsers/springBoot.parser';
import type { DashboardProps } from './types';

import { NginxErrorDashboard } from './formats/nginx-error/NginxErrorDashboard';

import { POSTGRESQL_JSON_FORMAT, POSTGRESQL_JSON_NAME } from '../../core/logs/parsers/postgresqlJson.parser';
import { LogExplorer } from '../explorer/LogExplorer';

import './DashboardScreen.css';

/**
 * Selecciona el dashboard correspondiente
 * al formato detectado por LogLens.
 */
export function DashboardScreen(props: DashboardProps) {
  switch (props.result.format) {
    case POSTGRESQL_JSON_FORMAT: {
      const level = Object.keys(props.result.levelCounts).sort().map((value) => ({ value, label: value }));
      return <LogExplorer file={props.file} formatId={POSTGRESQL_JSON_FORMAT} format={POSTGRESQL_JSON_NAME}
        problem={null} totalRecords={props.result.parsedLines} filterChoices={{ level }}
        onBack={props.onNewFile} backLabel="Importar otro archivo" />;
    }
    case SPRING_BOOT_FORMAT:
      if (props.result.springBoot) return <SpringBootDashboard {...props} summary={props.result.springBoot} />;
      break;
    case CLOUDFLARE_HTTP_FORMAT:
      if (props.result.cloudflareHttp) return <CloudflareHttpDashboard {...props} summary={props.result.cloudflareHttp} />;
      break;
    case 'docker-compose':
      if (props.result.dockerCompose) return <DockerComposeDashboard {...props} summary={props.result.dockerCompose} />;
      break;
    case 'laravel':
      if (props.result.laravel) return <LaravelDashboard {...props} summary={props.result.laravel} />;
      break;
    case 'http-access':
      if (props.result.httpAccess) return <HttpAccessDashboard {...props} summary={props.result.httpAccess} />;
      break;
    case 'nginx-error':
      return <NginxErrorDashboard {...props} />;

  }
  return (
        <main className="ll-dash-page">
          <div className="ll-dash-container">
            <h1>Formato sin dashboard</h1>

            <p>El formato {props.result.format} todavía no tiene una vista de resultados.</p>

            <button className="ll-dash-new" type="button" onClick={props.onNewFile}>
              Importar otro archivo
            </button>
          </div>
        </main>
  );
}
