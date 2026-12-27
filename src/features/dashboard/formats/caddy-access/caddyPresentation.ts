export const caddyNumber = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
export const caddyLatency = (value: number | null) => value === null ? 'Sin datos' :
  value > 0 && value < .001 ? '<0,001 ms' : caddyNumber.format(value) + ' ms';
