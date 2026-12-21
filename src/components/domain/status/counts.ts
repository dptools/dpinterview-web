// Sums of the per-site, per-type status rows, for the views that aggregate them.

import { STATUS_COUNT_FIELDS, StatusCountField, StatusRow } from '@/lib/types/status_summary';

export interface SiteStatusRow extends Record<StatusCountField, number> {
    site: string;
}

/**
 * Adds up every count field over a set of status rows.
 *
 * Args:
 *     rows: Rows of status counts.
 *
 * Returns:
 *     Each count field summed over the rows; zero for no rows.
 */
export function sumCounts(rows: Record<StatusCountField, number>[]): Record<StatusCountField, number> {
    const totals = Object.fromEntries(STATUS_COUNT_FIELDS.map((field) => [field, 0])) as Record<StatusCountField, number>;
    for (const row of rows) {
        for (const field of STATUS_COUNT_FIELDS) {
            totals[field] += row[field];
        }
    }
    return totals;
}

/**
 * Combines the interview types of each site into one row.
 *
 * Args:
 *     rows: Status rows, one per site and interview type.
 *
 * Returns:
 *     One row per site, ordered by site.
 */
export function countsBySite(rows: StatusRow[]): SiteStatusRow[] {
    const sites = [...new Set(rows.map((row) => row.site))].sort();
    return sites.map((site) => ({
        site,
        ...sumCounts(rows.filter((row) => row.site === site)),
    }));
}

/**
 * Expected interviews neither transcribed nor with TranscribeMe now.
 *
 * Args:
 *     counts: Status counts of any grouping.
 *
 * Returns:
 *     Expected count less completed and awaiting TranscribeMe.
 */
export function remaining(counts: Record<StatusCountField, number>): number {
    return counts.expected - counts.completed - counts.awaiting_transcribeme;
}
