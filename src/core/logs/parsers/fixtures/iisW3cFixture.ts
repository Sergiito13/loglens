export const iisHeader = '#Software: Microsoft Internet Information Services 10.0';
export const iisFields = '#Fields: date time cs-method cs-uri-stem cs-uri-query sc-status sc-substatus sc-win32-status time-taken';
export const iisReordered = '#Fields: sc-status time cs-uri-stem date cs-method sc-substatus time-taken sc-win32-status';
export const iisSample = [
  iisHeader, '#Version: 1.0', iisFields,
  '2026-12-19 23:59:58 GET /demo token=do-not-export 404 3 0 42',
  '',
  iisReordered,
  '503 00:00:01 /café 2026-12-20 POST 2 300 64',
  '200 00:00:02 /ok 2026-12-20 GET - - -',
  'mismatched',
].join('\r\n');
