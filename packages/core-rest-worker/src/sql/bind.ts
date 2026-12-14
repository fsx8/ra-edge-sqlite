/**
 * Converts a request-body value into something the SQLite drivers can bind.
 * Objects and arrays (e.g. columns configured with `transforms.json`, which are
 * parsed on read) are serialized back to JSON text; everything else is passed
 * through unchanged.
 */
export function toBindValue(value: unknown): unknown {
  if (typeof value === "object" && value !== null) {
    return JSON.stringify(value);
  }
  return value;
}
