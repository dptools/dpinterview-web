'use client'
import * as React from 'react';

import Link from '@mui/material/Link';

import { completionRate, formatRate, StateBreakdown, StatusBar } from '@/components/domain/SiteStatusChart';
import { remaining, sumCounts } from '@/components/domain/status/counts';
import { INTERVIEW_STATE_LABELS, STATE_GROUPS } from '@/components/domain/status/labels';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { InterviewState, StatusCountField, StatusRow } from '@/lib/types/status_summary';

type Counts = Record<StatusCountField, number>;

// Where each state's interviews are listed
const STATE_LINKS: Partial<Record<InterviewState, string>> = {
    awaiting_transcribeme: '/issues/awaitingVendorTranscription',
    stuck_in_pipeline: '/issues/pendingTranscriptionPush',
    failed_qc: '/issues/audioQcFailed',
    no_single_combined_audio: '/status/noSingleCombined',
    unmatched: '/status/unmatched',
    stuck_transcribeme: '/issues/awaitingVendorTranscription',
    upstream_issue: '/status/unmatched',
};

function HeadlineRow({ label, counts, emphasis }: { label: string; counts: Counts; emphasis?: boolean }) {
    const size = emphasis ? 'text-2xl font-semibold' : 'text-lg';
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <div className="grid grid-cols-subgrid col-span-6 items-baseline rounded-sm hover:bg-muted/60 cursor-default">
                    <span className={`self-center ${emphasis ? 'font-semibold' : 'text-muted-foreground'}`}>{label}</span>
                    <span className={`${size} tabular-nums text-right`}>{counts.completed.toLocaleString()}</span>
                    <span className="self-center text-sm tabular-nums text-muted-foreground">{formatRate(completionRate(counts))}</span>
                    <span className={`${size} tabular-nums text-right`}>{counts.awaiting_transcribeme.toLocaleString()}</span>
                    <span className={`${size} tabular-nums text-right`}>{remaining(counts).toLocaleString()}</span>
                    <div className="self-center">
                        <StatusBar counts={counts} className={emphasis ? 'h-6' : 'h-4'} />
                    </div>
                </div>
            </TooltipTrigger>
            <TooltipContent side="bottom">
                <div className="font-semibold mb-1">{label} · {formatRate(completionRate(counts))} complete</div>
                <StateBreakdown counts={counts} />
            </TooltipContent>
        </Tooltip>
    );
}

function StateName({ state, label }: { state: InterviewState; label: string }) {
    return (
        <span className="inline-flex items-center gap-2">
            <span className="inline-block size-3 rounded-sm" style={{ background: `var(--state-${state})` }} />
            {label}
        </span>
    );
}

function StateLink({ state }: { state: InterviewState }) {
    const href = STATE_LINKS[state];
    return href ? <Link href={href} underline="hover">List →</Link> : null;
}

function StateTable({ columns }: { columns: { label: string; counts: Counts }[] }) {
    return (
        <table className="text-sm tabular-nums">
            <thead>
                <tr className="text-muted-foreground">
                    <th className="text-left font-normal pr-6 pb-1">State</th>
                    {columns.map((column) => (
                        <th key={column.label} className="text-right font-normal px-3 pb-1">{column.label}</th>
                    ))}
                    <th />
                </tr>
            </thead>
            {STATE_GROUPS.map((group) => (
                <tbody key={group.label} className="border-t">
                    <tr className="font-medium">
                        <td className="pr-6 pt-2">
                            {group.states.length === 1 ? <StateName state={group.states[0]} label={group.label} /> : group.label}
                        </td>
                        {columns.map((column) => (
                            <td key={column.label} className="text-right px-3 pt-2">
                                {group.states.reduce((total, state) => total + column.counts[state], 0).toLocaleString()}
                            </td>
                        ))}
                        <td className="pl-3 pt-2 font-normal">{group.states.length === 1 && <StateLink state={group.states[0]} />}</td>
                    </tr>
                    {group.states.length > 1 && group.states.map((state) => (
                        <tr key={state} className="text-muted-foreground">
                            <td className="pr-6 pl-4"><StateName state={state} label={INTERVIEW_STATE_LABELS[state]} /></td>
                            {columns.map((column) => (
                                <td key={column.label} className="text-right px-3">{column.counts[state].toLocaleString()}</td>
                            ))}
                            <td className="pl-3"><StateLink state={state} /></td>
                        </tr>
                    ))}
                </tbody>
            ))}
        </table>
    );
}

/** Done, sent and remaining counts with a status bar for all interviews and each type, then counts by state. */
export default function StatusOverview({ rows }: { rows: StatusRow[] }) {
    const columns = [
        { label: 'All', counts: sumCounts(rows) },
        { label: 'PSYCHS', counts: sumCounts(rows.filter((row) => row.interview_type === 'psychs')) },
        { label: 'Open', counts: sumCounts(rows.filter((row) => row.interview_type === 'open')) },
    ];

    return (
        <div className="space-y-8">
            <div className="grid grid-cols-[auto_auto_auto_auto_auto_1fr] gap-x-5 gap-y-3 items-baseline">
                <span />
                <span className="text-sm text-muted-foreground text-right">Done</span>
                <span />
                <span className="text-sm text-muted-foreground text-right">Sent</span>
                <span className="text-sm text-muted-foreground text-right">Remaining</span>
                <span />
                {columns.map((column, index) => (
                    <HeadlineRow key={column.label} label={column.label} counts={column.counts} emphasis={index === 0} />
                ))}
            </div>
            <StateTable columns={columns} />
        </div>
    );
}
