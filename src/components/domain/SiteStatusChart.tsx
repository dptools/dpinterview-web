'use client'
import * as React from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { INTERVIEW_STATE_LABELS } from '@/components/domain/status/labels';
import { SiteStatusRow } from '@/components/domain/status/counts';
import { INTERVIEW_STATES, InterviewState, StatusCountField } from '@/lib/types/status_summary';

export function completionRate(row: Record<StatusCountField, number>): number | null {
    return row.expected > 0 ? row.completed / row.expected : null;
}

export function formatRate(rate: number | null): string {
    return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

function StateLegend() {
    return (
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground mb-4">
            {INTERVIEW_STATES.map((state) => (
                <span key={state} className="inline-flex items-center gap-2">
                    <span className="inline-block size-3 rounded-sm" style={{ background: `var(--state-${state})` }} />
                    {INTERVIEW_STATE_LABELS[state]}
                </span>
            ))}
        </div>
    );
}

/** Count of each state, then the expected total and the outside-denominator counts. */
export function StateBreakdown({ counts }: { counts: Record<StatusCountField, number> }) {
    return (
        <div className="space-y-1 tabular-nums">
            {INTERVIEW_STATES.map((state) => (
                <div key={state} className="flex justify-between gap-6">
                    <span>{INTERVIEW_STATE_LABELS[state]}</span>
                    <span>{counts[state]}</span>
                </div>
            ))}
            <div className="flex justify-between gap-6 border-t border-current/20 pt-1">
                <span>Expected</span>
                <span>{counts.expected}</span>
            </div>
            <div className="flex justify-between gap-6 opacity-80">
                <span>No runsheet (outside)</span>
                <span>{counts.no_runsheet}</span>
            </div>
            <div className="flex justify-between gap-6 opacity-80">
                <span>Declared missing (outside)</span>
                <span>{counts.declared_missing}</span>
            </div>
        </div>
    );
}

/** One stacked bar of the expected interviews by state (all, or the given ones), filling its container. */
export function StatusBar({ counts, states = INTERVIEW_STATES, className = 'h-4' }: {
    counts: Record<StatusCountField, number>;
    states?: readonly InterviewState[];
    className?: string;
}) {
    const segments = states.filter((state) => counts[state] > 0);
    return (
        <div className={`flex w-full gap-[2px] ${className}`}>
            {segments.map((state, index) => (
                <div
                    key={state}
                    className={index === segments.length - 1 ? 'rounded-r-[4px]' : ''}
                    style={{
                        flexGrow: counts[state],
                        flexBasis: 0,
                        minWidth: 2,
                        background: `var(--state-${state})`,
                    }}
                />
            ))}
        </div>
    );
}

/**
 * Horizontal stacked bars, one per site, of runsheet-expected interviews by state.
 * Bars share one count scale; the no-runsheet excess is annotated past the bar end.
 */
export default function SiteStatusChart({ rows }: { rows: SiteStatusRow[] }) {
    const maxExpected = Math.max(1, ...rows.map((row) => row.expected));

    return (
        <div>
            <StateLegend />
            <div className="space-y-2">
                {rows.map((row) => (
                    <Tooltip key={row.site}>
                        <TooltipTrigger asChild>
                            <div className="grid grid-cols-[6.5rem_1fr] items-center gap-3 rounded-sm px-1 py-0.5 hover:bg-muted/60 cursor-default">
                                <span className="text-sm text-muted-foreground truncate">{row.site}</span>
                                <div className="flex items-center gap-2 min-w-0">
                                    <div style={{ width: `${(row.expected / maxExpected) * 80}%` }}>
                                        <StatusBar counts={row} />
                                    </div>
                                    <span className="text-sm tabular-nums text-foreground shrink-0">
                                        {formatRate(completionRate(row))}
                                    </span>
                                    {row.no_runsheet > 0 && (
                                        <span className="text-xs tabular-nums text-muted-foreground shrink-0">
                                            +{row.no_runsheet} no runsheet
                                        </span>
                                    )}
                                </div>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            <div className="font-semibold mb-1">{row.site} · {formatRate(completionRate(row))} complete</div>
                            <StateBreakdown counts={row} />
                        </TooltipContent>
                    </Tooltip>
                ))}
            </div>
        </div>
    );
}
