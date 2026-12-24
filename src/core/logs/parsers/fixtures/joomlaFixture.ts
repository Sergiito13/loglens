export const joomlaHeader = "#\n#<?php die('Forbidden.'); ?>\n#Date: 2026-12-24 09:00:00 UTC\n#Software: Joomla! 6.2.0 Stable\n#Fields: datetime\tpriority\tclientip\tcategory\tmessage";
export const joomlaSample = [
  joomlaHeader,
  '2026-12-24T10:00:00+01:00\tINFO\t192.0.2.10\tdemo\tSynthetic error word, no error',
  '2026-12-24T09:00:01Z\tERROR\t-\tdemo\tSynthetic failure\twith tab',
  '#Fields: priority\tdate\ttime\tcategory\tmessage',
  'WARNING\t2026-12-24\t09:00:02\tdemo-case\tSynthetic warning',
  'ALERT\t2026-12-24\t09:00:03\tdemo-case\tSynthetic alert',
  'ERROR\t2026-02-30\t09:00:03\tdemo\tBad calendar date',
].join('\n');
