export const haproxyRows = [
  '192.0.2.10:54321 [26/Dec/2026:10:00:00.001] public~ web/srv1 0/1/2/5/8 200 1024 - - ---- 2/1/1/1/0 0/0 "GET /home?demo=yes HTTP/1.1"',
  'Dec 26 10:00:01 lb haproxy[123]: 192.0.2.11:12345 [26/Dec/2026:10:00:01.010] public~ web/srv2 1/100/3/900/1004 503 190 - - sH-- 12/8/6/2/+1 2/3 {test|header} "GET /api HTTP/1.1"',
  '<134>1 2026-12-26T10:00:02.020Z lb haproxy 123 - - 2001:db8::1:54321 [26/Dec/2026:10:00:02.020] public~ web/<NOSRV> 0/-1/-1/-1/0 400 80 - - PR-- 1/1/0/0/0 0/0 "<BADREQ>"',
  '192.0.2.12:54321 [26/Dec/2026:10:00:03.030] public~ static/srv1 0/0/1/7/+8 404 +20 - - ---- 1/1/1/1/0 0/0 "GET /assets HTTP/2.0"',
] as const;
