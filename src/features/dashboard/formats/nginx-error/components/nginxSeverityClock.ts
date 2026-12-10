export function formatLogClock(time: number, includeDate = false) {
  const iso = new Date(time).toISOString();
  const clock = iso.slice(11, 19);
  return includeDate ? `${iso.slice(0, 10).split('-').reverse().join('/')} · ${clock}` : clock;
}

export function spansLogDays(firstTime: number, lastTime: number) {
  return Math.floor(firstTime / 86_400_000) !== Math.floor(lastTime / 86_400_000);
}
