import { describe, it, expect } from 'vitest';
import { sanitizeFieldValue, sanitizeHeaderName, sanitizeRowValues } from '../sanitize';

describe('sanitizeFieldValue', () => {
  it('escapes HTML characters', () => {
    expect(sanitizeFieldValue('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('escapes double quotes', () => {
    expect(sanitizeFieldValue('"hello"')).toBe('&quot;hello&quot;');
  });

  it('escapes single quotes', () => {
    expect(sanitizeFieldValue("it's fine")).toBe("it&#x27;s fine");
  });

  it('escapes backticks', () => {
    expect(sanitizeFieldValue('`cmd`')).toBe('&#x60;cmd&#x60;');
  });

  it('preserves normal text', () => {
    expect(sanitizeFieldValue('João Silva 123')).toBe('João Silva 123');
  });

  it('converts non-string values to string', () => {
    expect(sanitizeFieldValue(42 as any)).toBe('42');
  });

  it('truncates to max length', () => {
    const long = 'a'.repeat(20_000);
    expect(sanitizeFieldValue(long).length).toBe(10_000);
  });
});

describe('sanitizeHeaderName', () => {
  it('removes HTML dangerous characters', () => {
    expect(sanitizeHeaderName('<Nome>')).toBe('Nome');
  });

  it('preserves valid header names', () => {
    expect(sanitizeHeaderName('Nome do Cliente')).toBe('Nome do Cliente');
  });

  it('trims whitespace', () => {
    expect(sanitizeHeaderName('  Coluna  ')).toBe('Coluna');
  });

  it('truncates to max length', () => {
    const long = 'a'.repeat(300);
    expect(sanitizeHeaderName(long).length).toBe(200);
  });
});

describe('sanitizeRowValues', () => {
  it('sanitizes all values in array', () => {
    const input = ['<b>bold</b>', 'normal', '"quoted"'];
    const result = sanitizeRowValues(input);
    expect(result[0]).toBe('&lt;b&gt;bold&lt;/b&gt;');
    expect(result[1]).toBe('normal');
    expect(result[2]).toBe('&quot;quoted&quot;');
  });

  it('returns empty array for empty input', () => {
    expect(sanitizeRowValues([])).toEqual([]);
  });
});
