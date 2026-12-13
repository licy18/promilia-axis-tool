import { isImmutableRuntimeDefinition } from '../../domain/immutableRuntimeData';

export const CANONICAL_HASH_ALGORITHM = 'fnv1a64-utf8-v1';

const textEncoder = new TextEncoder();
const immutableHashCache = new WeakMap();

export function canonicalizeValue(value) {
  return canonicalize(value, new WeakSet());
}

export function stableStringify(value) {
  return serializeCanonical(value, new WeakSet(), new WeakMap());
}

export function hashCanonicalValue(value) {
  const cacheable = value && typeof value === 'object' && isImmutableRuntimeDefinition(value);
  if (cacheable) {
    const cached = immutableHashCache.get(value);
    if (cached !== undefined) return cached;
  }
  const bytes = textEncoder.encode(stableStringify(value));
  // FNV-1a 64-bit, represented as unsigned halves. Every product is below
  // Number's exact integer limit; this preserves the existing byte contract
  // without allocating two BigInts for every byte of a source document.
  let high = 0xcbf29ce4;
  let low = 0x84222325;
  for (let i = 0; i < bytes.length; i++) {
    low = (low ^ bytes[i]) >>> 0;
    const product = low * 0x1b3;
    high = (Math.imul(high, 0x1b3) + ((product / 0x100000000) | 0) + (low << 8)) >>> 0;
    low = product >>> 0;
  }
  const hex = high.toString(16).padStart(8, '0') + low.toString(16).padStart(8, '0');
  if (cacheable) immutableHashCache.set(value, hex);
  return hex;
}

function serializeCanonical(value, ancestors, callCache) {
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return JSON.stringify(value);
  if (type === 'number') {
    if (Number.isNaN(value)) return '{"$number":"NaN"}';
    if (value === Number.POSITIVE_INFINITY) return '{"$number":"Infinity"}';
    if (value === Number.NEGATIVE_INFINITY) return '{"$number":"-Infinity"}';
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (type === 'bigint') return JSON.stringify({ $bigint: value.toString() });
  if (type === 'undefined') return '{"$undefined":true}';
  if (type === 'function' || type === 'symbol') {
    return JSON.stringify({ $unsupported: type });
  }
  if (value instanceof Date) return JSON.stringify({ $date: value.toISOString() });

  const immutable = isImmutableRuntimeDefinition(value);
  if (immutable) {
    const cached = callCache.get(value);
    if (cached !== undefined) return cached;
  }
  if (ancestors.has(value)) {
    throw new TypeError('Canonical values cannot contain circular references');
  }

  ancestors.add(value);
  let result;
  try {
    if (Array.isArray(value)) {
      const len = value.length;
      if (len === 0) {
        result = '[]';
      } else {
        let out = '[';
        for (let i = 0; i < len; i++) {
          if (i > 0) out += ',';
          out += i in value ? serializeCanonical(value[i], ancestors, callCache) : 'null';
        }
        result = out + ']';
      }
    } else if (value instanceof Map || value instanceof Set) {
      ancestors.delete(value);
      result = JSON.stringify(canonicalize(value, ancestors));
      ancestors.add(value);
    } else {
      const keys = Object.keys(value).sort((left, right) => left.localeCompare(right, 'en'));
      let out = '{';
      let first = true;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const prop = value[key];
        if (prop === undefined) continue;
        if (!first) out += ',';
        first = false;
        out += JSON.stringify(key) + ':' + serializeCanonical(prop, ancestors, callCache);
      }
      result = out + '}';
    }
  } finally {
    ancestors.delete(value);
  }
  if (immutable && !(value instanceof Map) && !(value instanceof Set)) {
    callCache.set(value, result);
  }
  return result;
}

function canonicalize(value, ancestors) {
  if (
    value == null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return { $number: 'NaN' };
    if (value === Number.POSITIVE_INFINITY) return { $number: 'Infinity' };
    if (value === Number.NEGATIVE_INFINITY) return { $number: '-Infinity' };
    return Object.is(value, -0) ? 0 : value;
  }
  if (typeof value === 'bigint') return { $bigint: value.toString() };
  if (typeof value === 'undefined') return { $undefined: true };
  if (typeof value === 'function' || typeof value === 'symbol') {
    return { $unsupported: typeof value };
  }
  if (value instanceof Date) return { $date: value.toISOString() };
  if (ancestors.has(value)) {
    throw new TypeError('Canonical values cannot contain circular references');
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map(entry => canonicalize(entry, ancestors));
    }
    if (value instanceof Map) {
      return {
        $map: [...value.entries()]
          .map(([key, entry]) => [
            canonicalize(key, ancestors),
            canonicalize(entry, ancestors),
          ])
          .sort((left, right) =>
            stableStringify(left[0]).localeCompare(
              stableStringify(right[0]),
              'en'
            )
          ),
      };
    }
    if (value instanceof Set) {
      return {
        $set: [...value]
          .map(entry => canonicalize(entry, ancestors))
          .sort((left, right) =>
            stableStringify(left).localeCompare(stableStringify(right), 'en')
          ),
      };
    }

    return Object.fromEntries(
      Object.keys(value)
        .sort((left, right) => left.localeCompare(right, 'en'))
        .filter(key => value[key] !== undefined)
        .map(key => [key, canonicalize(value[key], ancestors)])
    );
  } finally {
    ancestors.delete(value);
  }
}
