import { describe, expect, it } from 'vitest';
import { countIisW3cMatches, readIisFields, readIisRecord } from './iisW3cSyntax';

const fields = '#Fields: cs-method sc-win32-status time cs-uri-stem date sc-substatus sc-status';
const row = 'GET 0 22:30:55 /demo 2024-02-29 3 404';

describe('IIS W3C signature', () => {
  it('uses the declared ordering and validates UTC', () => {
    expect(countIisW3cMatches(['\uFEFF#Version: 1.0', fields, row])).toBe(3);
    const parsed = readIisRecord(row, readIisFields(fields)!);
    expect(parsed).toMatchObject({ timestamp: '2024-02-29T22:30:55Z', method: 'GET', path: '/demo', status: 404 });
    expect(parsed?.get('sc-substatus')).toBe('3');
  });
  it('allows status and timing to be omitted if IIS identifies itself', () => {
    const minimal = '#Fields: date time cs-method cs-uri-stem';
    expect(countIisW3cMatches(['#Software: Microsoft Internet Information Services 10.0', minimal, '2026-12-19 23:59:59 GET /ok'])).toBe(3);
    expect(countIisW3cMatches([minimal, '2026-12-19 23:59:59 GET /ok'])).toBe(0);
  });
  it.each([
    [fields], [row], [fields, row.replace('2024-02-29', '2023-02-29')],
    [fields, row + ' surplus'], [fields.replace('sc-status', 'date'), row],
    ['#Software: Other W3C Server', fields, row], [fields, '#Fields: unsupported', row],
  ])('does not classify incomplete, invalid or foreign records (%j)', (...lines) => {
    expect(countIisW3cMatches(lines)).toBe(0);
  });
});
