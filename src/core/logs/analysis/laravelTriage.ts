import { isLaravelVendorPath, laravelProjectPath } from './laravelApplicationFrame';
import type { LaravelExceptionGroup } from './laravelExceptionRanking';

const checks = {
  database: { area: 'Base de datos', check: 'Busca el SQLSTATE en el registro y revisa la consulta o conexión indicada.' },
  queue: { area: 'Colas y jobs', check: 'Busca el job en la traza y comprueba el motivo del fallo antes de revisar reintentos o timeouts.' },
  routing: { area: 'Rutas y recursos', check: 'Comprueba la ruta, el método y si el recurso solicitado existe.' },
  validation: { area: 'Validación', check: 'Revisa qué campo falló y la regla que lo valida.' },
  views: { area: 'Vistas Blade', check: 'Busca la plantilla original y comprueba las variables que recibe.' },
  application: { area: 'Código de la aplicación', check: 'Empieza por la línea indicada y revisa las llamadas anteriores en la traza.' },
  unknown: { area: 'Sin área identificada', check: 'Abre la excepción y busca la primera llamada de tu aplicación en la traza.' },
} as const;
type Area = keyof typeof checks;

function areaFor(group: LaravelExceptionGroup): Area {
  const name = group.exceptionClass.toLowerCase();
  if (name === 'illuminate\\database\\queryexception' || name === 'pdoexception') return 'database';
  if (/^illuminate\\queue\\(?:maxattemptsexceededexception|timeoutexceededexception|failontimeoutexceededexception|manuallyfailedexception)$/iu.test(name)) return 'queue';
  if (name === 'illuminate\\database\\eloquent\\modelnotfoundexception' ||
      /^symfony\\component\\httpkernel\\exception\\(?:notfound|methodnotallowed)httpexception$/u.test(name)) return 'routing';
  if (name === 'illuminate\\validation\\validationexception') return 'validation';
  if (name === 'illuminate\\view\\viewexception') return 'views';
  const projectPath = laravelProjectPath(group.location?.path ?? '') ?? laravelProjectPath(group.sampleProjectFrame?.path ?? '');
  if (projectPath?.startsWith('routes/')) return 'routing';
  return projectPath ? 'application' : 'unknown';
}

function diagnose(group: LaravelExceptionGroup) {
  const { levelCounts, location, sampleProjectFrame } = group;
  const critical = (levelCounts.CRITICAL ?? 0) + (levelCounts.ALERT ?? 0) + (levelCounts.EMERGENCY ?? 0);
  const errors = levelCounts.ERROR ?? 0;
  const area = areaFor(group);
  const projectPath = location ? laravelProjectPath(location.path) : null;
  const samplePath = sampleProjectFrame ? laravelProjectPath(sampleProjectFrame.path) : null;
  return {
    group, critical, errors, ...checks[area],
    origin: !location ? null : {
      label: isLaravelVendorPath(location.path) ? 'Archivo en vendor' : 'Ubicación registrada',
      text: `${projectPath ?? location.path}:${location.line}`,
      fullPath: `${location.path}:${location.line}`,
    },
    sample: sampleProjectFrame && samplePath ? {
      text: `${samplePath}:${sampleProjectFrame.line}`,
      fullPath: `${sampleProjectFrame.path}:${sampleProjectFrame.line}`,
    } : null,
  };
}

export function laravelTriage(groups: readonly LaravelExceptionGroup[]) {
  return groups.map(diagnose)
    .filter(({ critical, errors }) => critical > 0 || errors > 0)
    .sort((a, b) => b.critical - a.critical || b.errors - a.errors || b.group.count - a.group.count)
    .slice(0, 3);
}
