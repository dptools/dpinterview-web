// Interview status for the pipeline status dashboard, per site and interview type.
// Every runsheet-expected interview lands in exactly one state; the
// outside-denominator counts sit alongside without adding to `expected`.

// Ordered from done to furthest from it, the order the status bars stack in
export const INTERVIEW_STATES = [
    "completed",
    "awaiting_transcribeme",
    "audio_to_select",
    "failed_qc",
    "unmatched",
    "tracks_to_combine",
    "stuck_in_pipeline",
    "stuck_transcribeme",
    "incomplete_recording",
    "upstream_issue",
] as const;

export type InterviewState = (typeof INTERVIEW_STATES)[number];

export const INTERVIEW_TYPES = ["psychs", "open"] as const;

export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const STATUS_COUNT_FIELDS = [
    ...INTERVIEW_STATES,
    "expected",
    // Outside the denominator
    "declared_missing",
    "no_runsheet",
    "not_uploaded",
    // Annotations over the expected interviews
    "ambiguous_match",
    "manually_matched",
] as const;

export type StatusCountField = (typeof STATUS_COUNT_FIELDS)[number];

export interface StatusRow extends Record<StatusCountField, number> {
    site: string;
    interview_type: InterviewType;
}

export interface SiteJournalRow {
    site: string;
    journals: number;
    subjects_with_journals: number;
}

// Runsheet entries with no matched recording (the unmatched and upstream_issue states),
// by the action that would resolve them
export const UNMATCHED_CATEGORIES = [
    "link_candidate",
    "other_type",
    "unparsed_file",
    "upstream_issue",
] as const;

export type UnmatchedCategory = (typeof UNMATCHED_CATEGORIES)[number];

export interface UnmatchedRow {
    expected_name: string;
    site: string;
    subject_id: string;
    interview_type: string;
    event_name: string;
    expected_date: string;
    expected_day: number;
    category: UnmatchedCategory;
    candidate_interview: string | null;
    candidate_offset_days: number | null;
}

// Expected interviews without a single combined-audio file, by the audio they do have
export const NO_SINGLE_COMBINED_CATEGORIES = [
    "multiple_combined",
    "separate_tracks",
    "one_track",
    "unrecognized_audio",
    "no_audio",
] as const;

export type NoSingleCombinedCategory = (typeof NO_SINGLE_COMBINED_CATEGORIES)[number];

export interface NoSingleCombinedRow {
    expected_name: string;
    interview_name: string;
    site: string;
    subject_id: string;
    interview_type: string;
    category: NoSingleCombinedCategory;
    n_combined_audio: number;
    n_participant_audio: number;
    n_interviewer_audio: number;
    n_audio: number;
}

// Newest imported recording date (YYYY-MM-DD) of each kind
export interface NewestRecordings {
    interview: string | null;
    journal: string | null;
}

export interface StatusSummary {
    rows: StatusRow[];
    journals: SiteJournalRow[];
    newest_recordings: NewestRecordings;
}
