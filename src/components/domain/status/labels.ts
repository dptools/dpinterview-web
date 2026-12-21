// Display text for the pipeline status dashboard's states and categories.

import { InterviewState, NoSingleCombinedCategory, UnmatchedCategory } from '@/lib/types/status_summary';

export const INTERVIEW_STATE_LABELS: Record<InterviewState, string> = {
    completed: "Completed",
    awaiting_transcribeme: "Awaiting TranscribeMe",
    stuck_transcribeme: "Stuck at TranscribeMe",
    stuck_in_pipeline: "Stuck in pipeline",
    failed_qc: "Failed QC",
    unmatched: "Unmatched",
    upstream_issue: "Upstream issue",
    audio_to_select: "Audio to select",
    tracks_to_combine: "Tracks to combine",
    incomplete_recording: "Incomplete recording",
};

export const INTERVIEW_STATE_DESCRIPTIONS: Record<InterviewState, string> = {
    completed: "A transcript of the matched recording has been imported.",
    awaiting_transcribeme: "Audio was sent to TranscribeMe in the last 60 days and the transcript hasn't come back yet.",
    stuck_transcribeme: "Audio was sent to TranscribeMe more than 60 days ago and no transcript has come back. Chase it with TranscribeMe.",
    stuck_in_pipeline: "The matched recording has the one combined-audio file transcription needs, but it hasn't been sent to TranscribeMe: something in the pipeline is snagged.",
    failed_qc: "The combined audio failed audio QC and hasn't been overridden, so it won't be sent for transcription.",
    unmatched: "No recording matches this runsheet entry (none of the same subject and type within 10 days, and no manual link), but the pipeline holds a lead: an unclaimed recording nearby or a raw file the crawler couldn't date.",
    upstream_issue: "No recording reached the pipeline for this runsheet entry, and nothing in it explains the gap: the file is missing at the site or in the Lochness transfer.",
    audio_to_select: "The matched recording has several combined-audio files, or audio the crawler couldn't label: someone has to pick or tag the combined recording.",
    tracks_to_combine: "Participant and interviewer tracks arrived separately, with no combined recording: they need combining.",
    incomplete_recording: "Only one track, or no audio at all, arrived for the matched recording: the rest has to come from the site.",
};

export const UNMATCHED_CATEGORY_LABELS: Record<UnmatchedCategory, string> = {
    link_candidate: "Link candidate",
    other_type: "Other type",
    unparsed_file: "Undated raw file",
    upstream_issue: "Upstream issue",
};

export const UNMATCHED_CATEGORY_DESCRIPTIONS: Record<UnmatchedCategory, string> = {
    link_candidate: "An unclaimed interview of the same type is nearest this runsheet entry. Link it on the interview's QC form.",
    other_type: "An unclaimed interview of the other type sits within 10 days; the type may be mislabelled.",
    unparsed_file: "The subject has a raw folder or loose file the crawler couldn't date, which may or may not hold this interview. Resolve it on Runsheet Match.",
    upstream_issue: "Nothing in the pipeline explains the gap: the file is missing at the site or in the Lochness transfer. Check SharePoint, then follow up with the site.",
};

export const NO_SINGLE_COMBINED_CATEGORY_LABELS: Record<NoSingleCombinedCategory, string> = {
    multiple_combined: "Several combined",
    separate_tracks: "Separate tracks only",
    one_track: "One track only",
    unrecognized_audio: "Unrecognized audio",
    no_audio: "No audio",
};

export const NO_SINGLE_COMBINED_CATEGORY_DESCRIPTIONS: Record<NoSingleCombinedCategory, string> = {
    multiple_combined: "More than one combined-audio file, often one per part of a multi-part interview, and the QC runner won't choose between them. Review on Multiple Combined Audio.",
    separate_tracks: "Participant and interviewer tracks both arrived, but nothing in the pipeline combines them yet.",
    one_track: "Only one of the participant or interviewer tracks arrived, and no combined recording. Follow up with the site.",
    unrecognized_audio: "Audio files the crawler couldn't assign a role. If one is the combined recording, tag it on Unlabelled Audio.",
    no_audio: "The matched interview has no audio file, or every one is ignored. Follow up with the site.",
};

// The overview's grouping of the states, in bar order: what has been found, then what is still needed
export const STATE_SECTIONS: { label: string; groups: { label: string; states: readonly InterviewState[] }[] }[] = [
    {
        label: "Found",
        groups: [
            { label: "Done", states: ["completed"] },
            { label: "Sent", states: ["awaiting_transcribeme"] },
        ],
    },
    {
        label: "Still needed",
        groups: [
            { label: "Pipeline work", states: ["audio_to_select", "failed_qc", "unmatched", "tracks_to_combine", "stuck_in_pipeline", "stuck_transcribeme"] },
            { label: "Upstream", states: ["incomplete_recording", "upstream_issue"] },
        ],
    },
];
