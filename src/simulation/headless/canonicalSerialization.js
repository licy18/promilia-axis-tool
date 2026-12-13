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
  if (value === undefined) return 'cbf29ce484222325';
  const cacheable = value !== null && typeof value === 'object' && isImmutableRuntimeDefinition(value);
  if (cacheable) {
    const cached = immutableHashCache.get(value);
    if (cached !== undefined) return cached;
  }
  const str = serializeCanonical(value, new WeakSet(), new WeakMap());
  const hex = hashUtf8Fnv1a64(str);
  if (cacheable) immutableHashCache.set(value, hex);
  return hex;
}

const isArrayIndexKey = key => {
  const c = key.charCodeAt(0);
  if (c < 48 || c > 57) return false;
  const n = key >>> 0;
  return n !== 4294967295 && String(n) === key;
};

function sortObjectKeysCanonical(value) {
  const keys = Object.keys(value);
  let hasDigit = false;
  for (let i = 0; i < keys.length; i++) {
    const c = keys[i].charCodeAt(0);
    if (c >= 48 && c <= 57) { hasDigit = true; break; }
  }
  if (!hasDigit) {
    return keys.sort((left, right) => left.localeCompare(right, 'en'));
  }
  const indexKeys = [];
  const otherKeys = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (isArrayIndexKey(k)) indexKeys.push(k);
    else otherKeys.push(k);
  }
  if (indexKeys.length > 1) indexKeys.sort((a, b) => Number(a) - Number(b));
  if (otherKeys.length > 1) otherKeys.sort((left, right) => left.localeCompare(right, 'en'));
  return indexKeys.length ? [...indexKeys, ...otherKeys] : otherKeys;
}

function hashUtf8Fnv1a64(str) {
  if (str === undefined) return 'cbf29ce484222325';
  let high = 0xcbf29ce4 | 0;
  let low = 0x84222325 | 0;
  if (typeof Buffer === 'function') {
    const bytes = Buffer.from(str, 'utf8');
    const len = bytes.length;
    for (let i = 0; i < len; i++) {
      low ^= bytes[i];
      const lowL = low & 0xffff;
      const lowH = low >>> 16;
      const prodL = lowL * 0x1b3;
      const prodH = lowH * 0x1b3 + (prodL >>> 16);
      high = (Math.imul(high, 0x1b3) + (prodH >>> 16) + (low << 8)) | 0;
      low = (prodL & 0xffff) | (prodH << 16);
    }
  } else {
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const code = str.charCodeAt(i);
      if (code < 0x80) {
        low ^= code;
        const lowL = low & 0xffff;
        const lowH = low >>> 16;
        const prodL = lowL * 0x1b3;
        const prodH = lowH * 0x1b3 + (prodL >>> 16);
        high = (Math.imul(high, 0x1b3) + (prodH >>> 16) + (low << 8)) | 0;
        low = (prodL & 0xffff) | (prodH << 16);
      } else {
        let end = i + 1;
        while (end < len && str.charCodeAt(end) >= 0x80) end++;
        const bytes = textEncoder.encode(str.slice(i, end));
        for (let j = 0; j < bytes.length; j++) {
          low ^= bytes[j];
          const lowL = low & 0xffff;
          const lowH = low >>> 16;
          const prodL = lowL * 0x1b3;
          const prodH = lowH * 0x1b3 + (prodL >>> 16);
          high = (Math.imul(high, 0x1b3) + (prodH >>> 16) + (low << 8)) | 0;
          low = (prodL & 0xffff) | (prodH << 16);
        }
        i = end - 1;
      }
    }
  }
  return (high >>> 0).toString(16).padStart(8, '0') + (low >>> 0).toString(16).padStart(8, '0');
}

function serializeCanonical(value, ancestors, callCache, isTopLevel = true) {
  if (value === undefined) return isTopLevel ? undefined : 'null';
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
          out += i in value ? serializeCanonical(value[i], ancestors, callCache, false) : 'null';
        }
        result = out + ']';
      }
    } else if (value instanceof Map || value instanceof Set) {
      ancestors.delete(value);
      result = JSON.stringify(canonicalize(value, ancestors));
      ancestors.add(value);
    } else {
      const keys = sortObjectKeysCanonical(value);
      let out = '{';
      let first = true;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const prop = value[key];
        if (prop === undefined) continue;
        if (!first) out += ',';
        first = false;
        out += JSON.stringify(key) + ':' + serializeCanonical(prop, ancestors, callCache, false);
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
