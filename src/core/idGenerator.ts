/**
 * PPS-X Structured Identifier Generator
 * Enforces:
 * - FRM-0001 (Farm)
 * - FLD-0001 (Field — persistent physical field across crop changes)
 * - CYC-0001 (Crop Cycle — new cycle per planting period)
 * - EVT-0001 (Sampling Event)
 * - PNT-001  (Sampling Point)
 * - SMP-000001 (Sample)
 */

export type IdPrefix = 'FRM' | 'FLD' | 'CYC' | 'EVT' | 'PNT' | 'SMP';

const PAD_LENGTHS: Record<IdPrefix, number> = {
  FRM: 4,
  FLD: 4,
  CYC: 4,
  EVT: 4,
  PNT: 3,
  SMP: 6,
};

export function formatStructuredId(prefix: IdPrefix, sequence: number): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `${prefix}-${String(safeSeq).padStart(PAD_LENGTHS[prefix], '0')}`;
}

export function nextStructuredId(prefix: IdPrefix, existingIds: string[]): string {
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  let maxSeq = 0;
  for (const id of existingIds) {
    const match = regex.exec(id.trim());
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return formatStructuredId(prefix, maxSeq + 1);
}

export function isValidStructuredId(prefix: IdPrefix, value: string): boolean {
  const pad = PAD_LENGTHS[prefix];
  const regex = new RegExp(`^${prefix}-\\d{${pad},}$`);
  return regex.test(value.trim());
}
