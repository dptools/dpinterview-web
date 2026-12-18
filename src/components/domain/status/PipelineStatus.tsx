'use client'
import * as React from 'react';
import { useMemo } from 'react';

import Typography from '@mui/joy/Typography';
import { GridColDef } from '@mui/x-data-grid';
import { ChevronRight } from 'lucide-react';

import MuiDataGrid from '@/components/mui/MuiDataGrid';
import SiteStatusChart from '@/components/domain/SiteStatusChart';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { INTERVIEW_STATE_DESCRIPTIONS, INTERVIEW_STATE_LABELS } from '@/components/domain/status/labels';
import { countsBySite, remaining, SiteStatusRow } from '@/components/domain/status/counts';
import StatusOverview from '@/components/domain/status/StatusOverview';
import { INTERVIEW_STATES, StatusSummary } from '@/lib/types/status_summary';

function sumBy<T>(rows: T[], pick: (row: T) => number): number {
    return rows.reduce((total, row) => total + pick(row), 0);
}

function daysAgo(date: string | null): string {
    if (!date) return '—';
    const days = Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
    return `${days} days ago`;
}

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
    return (
        <div className="rounded-lg border px-4 py-3 h-full">
            <Typography level="body-sm" sx={{ color: 'text.secondary' }}>{label}</Typography>
            <Typography level="h4" sx={{ fontWeight: 600 }}>{value}</Typography>
            {note && <Typography level="body-xs" sx={{ color: 'text.tertiary' }}>{note}</Typography>}
        </div>
    );
}

function NoteRow({ label, value, detail }: { label: string; value: string; detail: string }) {
    return (
        <>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium text-right">{value}</dd>
            <dd className="text-muted-foreground">{detail}</dd>
        </>
    );
}

function StateDefinitions() {
    return (
        <Collapsible>
            <CollapsibleTrigger className="group flex items-center gap-2 cursor-pointer">
                <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
                <Typography level="title-sm">What the states mean</Typography>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 max-w-3xl text-sm">
                    {INTERVIEW_STATES.map((state) => (
                        <React.Fragment key={state}>
                            <dt className="inline-flex items-center gap-2 self-start font-medium whitespace-nowrap">
                                <span className="inline-block size-3 rounded-sm" style={{ background: `var(--state-${state})` }} />
                                {INTERVIEW_STATE_LABELS[state]}
                            </dt>
                            <dd className="text-muted-foreground">{INTERVIEW_STATE_DESCRIPTIONS[state]}</dd>
                        </React.Fragment>
                    ))}
                </dl>
                <Typography level="body-xs" sx={{ mt: 2, color: 'text.tertiary', maxWidth: '800px' }}>
                    An interview meeting several descriptions is counted once, in the first that applies:
                    unmatched or upstream issue, completed, failed QC, awaiting or stuck at TranscribeMe, audio to select, tracks to combine, incomplete recording, stuck in pipeline.
                </Typography>
            </CollapsibleContent>
        </Collapsible>
    );
}

const TABLE_COLUMNS: GridColDef[] = [
    { field: 'site', headerName: 'Site', width: 120 },
    { field: 'completion', headerName: '% Complete', width: 110, type: 'number' },
    { field: 'remaining', headerName: 'Remaining', width: 110, type: 'number' },
    { field: 'expected', headerName: 'Expected', width: 100, type: 'number' },
    ...INTERVIEW_STATES.map((state): GridColDef => ({
        field: state,
        headerName: INTERVIEW_STATE_LABELS[state],
        width: 150,
        type: 'number',
    })),
];

// Counts kept out of the completion rate, plus annotations over the expected interviews,
// split by whether someone has something to resolve
const APPENDIX_COUNTS = {
    needs_action: [
        { field: 'no_runsheet', label: 'No runsheet', description: 'Imported interviews no runsheet claims.' },
        { field: 'not_uploaded', label: 'Not uploaded', description: 'Runsheets neither declared missing nor confirming an upload with a date.' },
        { field: 'ambiguous_match', label: 'Ambiguous match', description: 'Expected interviews matched to several recordings.' },
    ],
    reference: [
        { field: 'declared_missing', label: 'Declared missing', description: 'Runsheets marked as missing all their data, with an M1–M6 reason code.' },
        { field: 'manually_matched', label: 'Manually matched', description: 'Expected interviews linked by hand on the QC form.' },
    ],
} as const satisfies Record<string, { field: keyof SiteStatusRow; label: string; description: string }[]>;

const APPENDIX_COLUMNS: GridColDef[] = [
    { field: 'site', headerName: 'Site', width: 120 },
    ...[...APPENDIX_COUNTS.needs_action, ...APPENDIX_COUNTS.reference].map((count): GridColDef => ({
        field: count.field,
        headerName: count.label,
        width: 150,
        type: 'number',
    })),
];

function AppendixGroup({ title, counts, sites }: {
    title: string;
    counts: readonly { field: keyof SiteStatusRow; label: string; description: string }[];
    sites: SiteStatusRow[];
}) {
    return (
        <div className="space-y-3">
            <Typography level="title-md">{title}</Typography>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {counts.map((count) => (
                    <StatTile
                        key={count.field}
                        label={count.label}
                        value={sumBy(sites, (row) => Number(row[count.field])).toLocaleString()}
                        note={count.description}
                    />
                ))}
            </div>
        </div>
    );
}

export default function PipelineStatus({ summary }: { summary: StatusSummary }) {
    const sites = useMemo(() => countsBySite(summary.rows), [summary]);
    // Most remaining first, so the largest backlogs lead
    const sortedSites = useMemo(() => [...sites].sort((a, b) => remaining(b) - remaining(a)), [sites]);

    const journals = sumBy(summary.journals, (row) => row.journals);
    const journalSubjects = sumBy(summary.journals, (row) => row.subjects_with_journals);

    const needsAction = sumBy(APPENDIX_COUNTS.needs_action, (count) => sumBy(sites, (row) => Number(row[count.field])));

    const tableRows = sites.map((row) => ({
        completion: row.expected > 0 ? Math.round((row.completed / row.expected) * 100) : null,
        remaining: remaining(row),
        ...row,
    }));

    return (
        <div className="container mx-auto p-4 space-y-8">
            <div>
                <Typography level="h2" sx={{ mb: 2, fontWeight: 'bold', color: 'primary.main' }}>
                    Pipeline Status
                </Typography>
                <Typography level="body-md" sx={{ maxWidth: '800px' }}>
                    Every interview a runsheet expects, in exactly one state. Counts kept out of the
                    completion rate are in the appendix at the bottom.
                </Typography>
            </div>

            <div className="space-y-6">
                <StatusOverview rows={summary.rows} />
                <dl className="grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1 text-sm tabular-nums w-fit">
                    <NoteRow
                        label="Newest interview recording"
                        value={summary.newest_recordings.interview ?? '—'}
                        detail={daysAgo(summary.newest_recordings.interview)}
                    />
                    <NoteRow
                        label="Newest audio journal"
                        value={summary.newest_recordings.journal ?? '—'}
                        detail={daysAgo(summary.newest_recordings.journal)}
                    />
                    <NoteRow
                        label="Audio journals"
                        value={journals.toLocaleString()}
                        detail={`from ${journalSubjects.toLocaleString()} subjects, ${journalSubjects > 0 ? (journals / journalSubjects).toFixed(1) : '—'} per subject`}
                    />
                </dl>
            </div>

            <div>
                <Typography level="h4" sx={{ mb: 1 }}>Expected interviews by site</Typography>
                <Typography level="body-sm" sx={{ mb: 2, color: 'text.secondary' }}>
                    Sorted by remaining interviews, most first. Bar length is the site&apos;s expected count.
                </Typography>
                <div className="mb-4">
                    <StateDefinitions />
                </div>
                <SiteStatusChart rows={sortedSites} />
            </div>

            <div>
                <Typography level="h4" sx={{ mb: 2 }}>Table view</Typography>
                <MuiDataGrid columns={TABLE_COLUMNS} rows={tableRows} getRowId={(row: SiteStatusRow) => row.site} height={600} pageSizeOptions={[50, 100]} />
            </div>

            <Collapsible className="border-t pt-4">
                <CollapsibleTrigger className="group flex items-center gap-2 cursor-pointer">
                    <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
                    <Typography level="h4">Appendix: outside the completion rate</Typography>
                    <Typography level="body-sm" sx={{ color: 'text.secondary' }}>
                        {needsAction.toLocaleString()} need action
                    </Typography>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-6 pt-4">
                    <AppendixGroup title="Needs action" counts={APPENDIX_COUNTS.needs_action} sites={sites} />
                    <AppendixGroup title="For reference" counts={APPENDIX_COUNTS.reference} sites={sites} />
                    <MuiDataGrid columns={APPENDIX_COLUMNS} rows={tableRows} getRowId={(row: SiteStatusRow) => row.site} height={400} pageSizeOptions={[50, 100]} />
                </CollapsibleContent>
            </Collapsible>
        </div>
    );
}
