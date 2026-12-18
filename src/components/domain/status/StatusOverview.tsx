'use client'
import * as React from 'react';

import { completionRate, formatRate, StateBreakdown, StatusBar } from '@/components/domain/SiteStatusChart';
import { sumCounts } from '@/components/domain/status/counts';
import { INTERVIEW_STATE_LABELS, STATE_SECTIONS } from '@/components/domain/status/labels';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { InterviewState, StatusCountField, StatusRow } from '@/lib/types/status_summary';

type Counts = Record<StatusCountField, number>;

interface Column {
    label: string;
    counts: Counts;
}

function sumStates(counts: Counts, states: readonly InterviewState[]): number {
    return states.reduce((total, state) => total + counts[state], 0);
}

function sectionStates(section: (typeof STATE_SECTIONS)[number]): InterviewState[] {
    return section.groups.flatMap((group) => group.states);
}

function Swatch({ state }: { state: InterviewState }) {
    return <span className="inline-block size-3 rounded-sm shrink-0" style={{ background: `var(--state-${state})` }} />;
}

/** The overall stacked bar, split into its found and still-needed parts. */
function OverallBar({ counts }: { counts: Counts }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <div className="flex gap-3 cursor-default">
                    {STATE_SECTIONS.map((section) => {
                        const total = sumStates(counts, sectionStates(section));
                        return (
                            <div key={section.label} className="min-w-0 space-y-1" style={{ flexGrow: total, flexBasis: 0 }}>
                                <div className="text-sm text-muted-foreground whitespace-nowrap">
                                    {section.label} <span className="tabular-nums">{formatRate(total / counts.expected)}</span>
                                </div>
                                <StatusBar counts={counts} states={sectionStates(section)} className="h-6" />
                            </div>
                        );
                    })}
                </div>
            </TooltipTrigger>
            <TooltipContent side="bottom">
                <div className="font-semibold mb-1">All · {formatRate(completionRate(counts))} complete</div>
                <StateBreakdown counts={counts} />
            </TooltipContent>
        </Tooltip>
    );
}

// A count with its share of the column's expected interviews
function CountCell({ value, expected, share, className = '' }: { value: number; expected: number; share?: boolean; className?: string }) {
    return (
        <td className={`text-right pl-6 whitespace-nowrap ${className}`}>
            {value.toLocaleString()}
            <span className="inline-block w-10 text-xs text-muted-foreground font-normal">
                {share && expected > 0 ? formatRate(value / expected) : ''}
            </span>
        </td>
    );
}

function StateTable({ columns }: { columns: Column[] }) {
    return (
        <table className="text-sm tabular-nums">
            <thead>
                <tr className="text-muted-foreground">
                    <th />
                    {columns.map((column) => (
                        <th key={column.label} className="text-right font-normal pl-6 pr-10 pb-1">{column.label}</th>
                    ))}
                </tr>
                <tr className="font-semibold border-t">
                    <td className="pr-6 py-1">Expected</td>
                    {columns.map((column) => (
                        <CountCell key={column.label} value={column.counts.expected} expected={column.counts.expected} className="py-1" />
                    ))}
                </tr>
            </thead>
            {STATE_SECTIONS.map((section) => (
                <tbody key={section.label} className="border-t-2 border-foreground/30">
                    <tr className="font-semibold">
                        <td className="pr-6 pt-3">{section.label}</td>
                        {columns.map((column) => (
                            <CountCell
                                key={column.label}
                                value={sumStates(column.counts, sectionStates(section))}
                                expected={column.counts.expected}
                                share
                                className="pt-3"
                            />
                        ))}
                    </tr>
                    {section.groups.map((group) => (
                        <React.Fragment key={group.label}>
                            <tr className="font-medium">
                                <td className="pr-6 pl-4 pt-1">
                                    <span className="inline-flex items-center gap-2">
                                        {group.states.length === 1 && <Swatch state={group.states[0]} />}
                                        {group.label}
                                    </span>
                                </td>
                                {columns.map((column) => (
                                    <CountCell
                                        key={column.label}
                                        value={sumStates(column.counts, group.states)}
                                        expected={column.counts.expected}
                                        share={group.states.includes('completed')}
                                        className="pt-1"
                                    />
                                ))}
                            </tr>
                            {group.states.length > 1 && group.states.map((state) => (
                                <tr key={state} className="text-muted-foreground">
                                    <td className="pr-6 pl-8">
                                        <span className="inline-flex items-center gap-2">
                                            <Swatch state={state} />
                                            {INTERVIEW_STATE_LABELS[state]}
                                        </span>
                                    </td>
                                    {columns.map((column) => (
                                        <CountCell key={column.label} value={column.counts[state]} expected={column.counts.expected} />
                                    ))}
                                </tr>
                            ))}
                        </React.Fragment>
                    ))}
                </tbody>
            ))}
        </table>
    );
}

/** The overall status bar, then expected interviews by state for all and each interview type. */
export default function StatusOverview({ rows }: { rows: StatusRow[] }) {
    const columns: Column[] = [
        { label: 'All', counts: sumCounts(rows) },
        { label: 'PSYCHS', counts: sumCounts(rows.filter((row) => row.interview_type === 'psychs')) },
        { label: 'Open', counts: sumCounts(rows.filter((row) => row.interview_type === 'open')) },
    ];

    return (
        // The table sets the width; the bar runs a little past it
        <div className="w-fit space-y-6">
            <div className="w-[110%]">
                <OverallBar counts={columns[0].counts} />
            </div>
            <StateTable columns={columns} />
        </div>
    );
}
