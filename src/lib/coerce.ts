const TRUE_VALUES = new Set(['true', '1', 'yes', 'on']);
const FALSE_VALUES = new Set(['false', '0', 'no', 'off']);

export function parseBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) {
    return true;
  }
  if (FALSE_VALUES.has(normalized)) {
    return false;
  }
  return undefined;
}

export function parseNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function coerceScalar(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  if (trimmed === '') {
    return value;
  }

  const bool = parseBoolean(trimmed);
  if (bool !== undefined && /^(true|false|yes|no|on|off)$/i.test(trimmed)) {
    return bool;
  }

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }

  if (trimmed === 'null') {
    return null;
  }

  return value;
}

export function coerceAgainstSample(value: unknown, sample: unknown): unknown {
  if (typeof sample === 'boolean') {
    return parseBoolean(value) ?? value;
  }
  if (typeof sample === 'number') {
    return parseNumber(value) ?? value;
  }
  if (sample === null && value === 'null') {
    return null;
  }
  return value;
}

export function coerceTree(value: unknown, sample: unknown): unknown {
  if (Array.isArray(value)) {
    const sampleItem = Array.isArray(sample) ? sample[0] : undefined;
    return value.map((item) => coerceTree(item, sampleItem));
  }

  if (isRecord(value) && isRecord(sample)) {
    const out: Record<string, unknown> = { ...value };
    for (const [key, child] of Object.entries(value)) {
      if (key in sample) {
        out[key] = coerceTree(child, sample[key]);
      } else {
        out[key] = coerceUnknown(child);
      }
    }
    return out;
  }

  if (sample !== undefined) {
    return coerceAgainstSample(value, sample);
  }

  return coerceUnknown(value);
}

function coerceUnknown(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => coerceUnknown(item));
  }
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      out[key] = coerceUnknown(child);
    }
    return out;
  }
  return coerceScalar(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
