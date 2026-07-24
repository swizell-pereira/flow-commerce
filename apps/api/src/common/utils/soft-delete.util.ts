/**
 * Soft-deleted rows still occupy unique indexes (tenantId+email, tenantId+name).
 * Rename the unique field so the original value can be reused by a new row.
 */
export function uniqueSafeDeletedValue(original: string, entityId: string): string {
  const marker = `__deleted__${entityId}`;
  const maxLen = 255;
  const truncated =
    original.length + marker.length > maxLen
      ? original.slice(0, Math.max(0, maxLen - marker.length))
      : original;
  return `${truncated}${marker}`;
}
