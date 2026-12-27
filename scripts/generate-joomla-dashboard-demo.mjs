import { writeFileSync } from 'node:fs';

/** Invented diagnostic messages and RFC 5737 addresses only. */
const rows = [
  '#',
  '#<?php die(\'Forbidden.\'); ?>',
  '#Date: 2026-12-27 09:00:00 UTC',
  '#Software: Joomla! 6.2.0 Stable',
  '#Fields: datetime\tpriority\tclientip\tcategory\tmessage',
];
for (let index = 0; index < 240; index++) {
  const time = new Date(Date.UTC(2026, 11, 27, 9, 0, index * 12)).toISOString().replace('.000Z', 'Z');
  let priority = 'INFO', category = 'system', message = 'Application task completed';
  if (index % 4 === 0) { category = 'cache'; message = 'Cache storage refreshed'; }
  if (index % 5 === 0) { category = 'authentication'; message = 'Authentication completed'; }
  if (index % 9 === 0) { category = 'update'; priority = 'NOTICE'; message = 'Extension update check finished'; }
  if (index % 13 === 0) { category = 'deprecated'; priority = 'WARNING'; message = 'Legacy API usage recorded by extension'; }
  if (index >= 72 && index < 110 && index % 2 === 0) { category = 'database'; priority = 'ERROR'; message = 'Database connection interrupted during request'; }
  if (index >= 156 && index < 190 && index % 3 === 0) { category = 'mail'; priority = 'WARNING'; message = 'Mail transport returned a temporary failure'; }
  if (index >= 198 && index < 225 && index % 3 === 0) { category = 'update'; priority = 'ERROR'; message = 'Extension package could not be applied'; }
  if (index === 217) { category = 'database'; priority = 'CRITICAL'; message = 'Database connection unavailable'; }
  if (index === 230) { category = 'mail'; priority = 'ERROR'; message = 'Mail transport did not complete'; }
  if (index === 239) { category = 'system'; priority = 'ALERT'; message = 'Application configuration could not be read'; }
  if (index % 59 === 0) category = '-';
  rows.push([time, priority, index % 3 === 0 ? '192.0.2.10' : '-', category, message].join('\t'));
  if (index === 150) rows.push('malformed synthetic record');
}
writeFileSync(process.argv[2] ?? 'docs/examples/joomla-dashboard-demo.log', rows.join('\n') + '\n');
