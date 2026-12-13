import { CloudflareHttpDashboard } from './formats/cloudflare-http/CloudflareHttpDashboard';
import { CLOUDFLARE_HTTP_FORMAT } from '../../core/logs/parsers/cloudflareHttp.parser';
import { DockerComposeDashboard } from './formats/docker-compose/DockerComposeDashboard';
import { HttpAccessDashboard } from './formats/http-access/HttpAccessDashboard';
import { LaravelDashboard } from './formats/laravel/LaravelDashboard';
import { SpringBootDashboard } from './formats/spring-boot/SpringBootDashboard';
import { SPRING_BOOT_FORMAT } from '../../core/logs/parsers/springBoot.parser';
import type { DashboardProps } from './types';

import { NginxErrorDashboard } from './formats/nginx-error/NginxErrorDashboard';

import { PostgresqlDashboard } from './formats/postgresql/PostgresqlDashboard';
import { POSTGRESQL_JSON_FORMAT } from '../../core/logs/parsers/postgresqlJson.parser';

import { MYSQL_ERROR_FORMAT, MYSQL_ERROR_NAME } from '../../core/logs/parsers/mysqlError.parser';
import { LogExplorer } from '../explorer/LogExplorer';

import './DashboardScreen.css';

/**
 * Selecciona el dashboard correspondiente
 * al formato detectado por LogLens.
 */
export function DashboardScreen(props: DashboardProps) {
  switch (props.result.format) {
    case MYSQL_ERROR_FORMAT:
      return <LogExplorer file={props.file} formatId={MYSQL_ERROR_FORMAT} format={MYSQL_ERROR_NAME}
        problem={null} totalRecords={props.result.parsedLines} onBack={props.onNewFile} backLabel="Importar otro archivo" />;
    case POSTGRESQL_JSON_FORMAT:
      if (props.result.postgresqlDashboard) return <PostgresqlDashboard {...props} summary={props.result.postgresqlDashboard} />;
      break;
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
