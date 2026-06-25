const MAX_FIELD_LENGTH = 10_000;
const MAX_HEADER_LENGTH = 200;

export function sanitizeFieldValue(value: string): string {
  return String(value)
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/`/g, '&#x60;')
    .slice(0, MAX_FIELD_LENGTH);
}

export function sanitizeHeaderName(name: string): string {
  return String(name)
    .replace(/[<>"'`]/g, '')
    .trim()
    .slice(0, MAX_HEADER_LENGTH);
}

export function sanitizeRowValues(values: string[]): string[] {
  return values.map(sanitizeFieldValue);
}
