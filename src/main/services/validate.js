/**
 * Typed error + argument validation helpers for IPC handlers.
 * Every user-facing error carries a stable `code` the renderer maps to
 * a translated message.
 */
class IPCError extends Error {
  constructor(code, extra) {
    super(code);
    this.name = 'IPCError';
    this.code = code;
    if (extra && typeof extra === 'object') Object.assign(this, extra);
  }
}

function assert(cond, code, extra) {
  if (!cond) throw new IPCError(code, extra);
}

function assertStr(v, code = 'INVALID_ARGS', maxLength = 32767) {
  assert(typeof v === 'string', code, { detail: 'Expected a string.' });
  assert(v.length <= maxLength, 'VALUE_TOO_LONG', {
    detail: `Value exceeds the ${maxLength} character Excel limit.`,
  });
  return v;
}

function assertInt(v, min, max, code = 'INVALID_ARGS') {
  assert(Number.isInteger(v) && v >= min && v <= max, code, {
    detail: `Expected an integer between ${min} and ${max}.`,
  });
  return v;
}

function assertBool(v, code = 'INVALID_ARGS') {
  assert(typeof v === 'boolean', code, { detail: 'Expected a boolean.' });
  return v;
}

module.exports = { IPCError, assert, assertStr, assertInt, assertBool };
