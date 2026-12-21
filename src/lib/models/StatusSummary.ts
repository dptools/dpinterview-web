import { unstable_cache } from "next/cache";

import { getConnection } from "@/lib/db";

import {
    NewestRecordings,
    SiteJournalRow,
    StatusRow,
    StatusSummary as StatusSummaryData,
    NoSingleCombinedRow,
    UnmatchedRow,
} from "@/lib/types/status_summary";

// Runsheet -> interview links: staff-set links first, then the ±10-day rule (as /issues/missing).
// Shared by every query here so they all agree on what counts as a match.
const MATCH_CTES = `
-- Staff-set runsheetIdentifier links (manual_qc holds one row per interview);
-- an unset identifier may be stored as '', which is not a link
manual_link AS (
    SELECT nullif(mq.qc_data->>'runsheetIdentifier', '') AS expected_name, mq.qc_target_id AS interview_name
    FROM manual_qc mq
    WHERE mq.qc_target_type = 'interview'
        AND nullif(mq.qc_data->>'runsheetIdentifier', '') IS NOT NULL
),
-- ±10-day rule (as /issues/missing), skipping any runsheet or interview a manual link already claims
rule_link AS (
    SELECT DISTINCT e.interview_name AS expected_name, i.interview_name
    FROM expected_interviews e
    JOIN interviews i
        ON i.subject_id = e.subject_id
        AND i.study_id = e.study_id
        AND i.interview_type = e.expected_interview_type
    JOIN interview_parts ip ON ip.interview_name = i.interview_name
    WHERE abs(e.expected_interview_day - ip.interview_day) <= 10
        AND NOT EXISTS (SELECT 1 FROM manual_link ml WHERE ml.expected_name = e.interview_name)
        AND NOT EXISTS (SELECT 1 FROM manual_link ml WHERE ml.interview_name = i.interview_name)
),
candidates AS (
    SELECT expected_name, interview_name, 'manual' AS match_source FROM manual_link
    UNION ALL
    SELECT expected_name, interview_name, 'rule' FROM rule_link
)
`;

// Each runsheet entry with no match, categorized by the action that would resolve it.
// First match wins: link_candidate > other_type > unparsed_file > upstream_issue.
// Shared by the site summary (which splits upstream_issue into its own state) and the breakdown.
const UNMATCHED_CTES = `
unmatched AS (
    SELECT e.*
    FROM expected_interviews e
    WHERE NOT EXISTS (SELECT 1 FROM candidates c WHERE c.expected_name = e.interview_name)
),
-- Imported interviews no runsheet entry has claimed, with their first day
unclaimed AS (
    SELECT i.interview_name, i.study_id, i.subject_id, i.interview_type, min(ip.interview_day) AS interview_day
    FROM interviews i
    JOIN interview_parts ip ON ip.interview_name = i.interview_name
    WHERE NOT EXISTS (SELECT 1 FROM candidates c WHERE c.interview_name = i.interview_name)
    GROUP BY i.interview_name, i.study_id, i.subject_id, i.interview_type
),
evidence AS (
    SELECT
        u.*,
        same_type.interview_name AS same_type_interview,
        same_type.offset_days AS same_type_offset,
        other_type.interview_name AS other_type_interview,
        other_type.offset_days AS other_type_offset,
        EXISTS (
            SELECT 1 FROM pipeline_ledger.pipeline_failures pf
            WHERE pf.pf_study_id = u.study_id AND pf.pf_subject_id = u.subject_id
                AND NOT pf.pf_resolved AND pf.pf_error_code IN ('datetime_parse', 'loose_file')
        ) AS has_unparsed_file
    FROM unmatched u
    -- Same-type unclaimed interview, only where this entry is its nearest runsheet entry of that type
    LEFT JOIN LATERAL (
        SELECT x.interview_name, abs(x.interview_day - u.expected_interview_day) AS offset_days
        FROM unclaimed x
        WHERE x.study_id = u.study_id AND x.subject_id = u.subject_id
            AND x.interview_type = u.expected_interview_type
            AND NOT EXISTS (
                SELECT 1 FROM expected_interviews e2
                WHERE e2.study_id = x.study_id AND e2.subject_id = x.subject_id
                    AND e2.expected_interview_type = x.interview_type
                    AND e2.interview_name <> u.interview_name
                    AND abs(e2.expected_interview_day - x.interview_day)
                        < abs(u.expected_interview_day - x.interview_day)
            )
        ORDER BY offset_days
        LIMIT 1
    ) same_type ON TRUE
    -- Other-type unclaimed interview within the ±10-day window: likely a mislabelled type
    LEFT JOIN LATERAL (
        SELECT x.interview_name, abs(x.interview_day - u.expected_interview_day) AS offset_days
        FROM unclaimed x
        WHERE x.study_id = u.study_id AND x.subject_id = u.subject_id
            AND x.interview_type <> u.expected_interview_type
            AND abs(x.interview_day - u.expected_interview_day) <= 10
        ORDER BY offset_days
        LIMIT 1
    ) other_type ON TRUE
),
unmatched_category AS (
    SELECT
        evidence.*,
        CASE
            WHEN same_type_interview IS NOT NULL THEN 'link_candidate'
            WHEN other_type_interview IS NOT NULL THEN 'other_type'
            WHEN has_unparsed_file THEN 'unparsed_file'
            ELSE 'upstream_issue'
        END AS category
    FROM evidence
)
`;

// One state per runsheet-expected interview. First matching state wins:
// unmatched / upstream_issue > completed > failed_qc > awaiting / stuck at TranscribeMe > audio states > stuck_in_pipeline.
// Shared by the site summary and the no-single-combined-audio breakdown so their counts agree.
const STATE_CTES = `
${MATCH_CTES},
${UNMATCHED_CTES},
matched AS (
    SELECT
        e.interview_name AS expected_name,
        e.study_id,
        e.subject_id,
        e.expected_interview_type AS interview_type,
        min(c.interview_name) AS interview_name,
        count(DISTINCT c.interview_name) AS n_candidates,
        coalesce(bool_or(c.match_source = 'manual'), FALSE) AS manual_match
    FROM expected_interviews e
    LEFT JOIN candidates c ON c.expected_name = e.interview_name
    GROUP BY e.interview_name, e.study_id, e.subject_id, e.expected_interview_type
),
interview_file AS (
    SELECT ip.interview_name, ifi.interview_file
    FROM interview_parts ip
    JOIN interview_files ifi ON ifi.interview_path = ip.interview_path
    WHERE NOT coalesce(ifi.ignored, FALSE)
),
-- Per-interview pipeline facts, each aggregated once and joined to matched below
transcribed AS (
    SELECT DISTINCT tf.identifier_name AS interview_name
    FROM transcript_files tf
    WHERE tf.identifier_type = 'interview'
),
audio_failed_qc AS (
    SELECT DISTINCT f.interview_name
    FROM interview_file f
    JOIN transcribeme.wav_conversion wc ON wc.wc_source_path = f.interview_file
    JOIN transcribeme.audio_qc aqc ON aqc.aqc_source_path = wc.wc_destination_path
    WHERE aqc.aqc_passed IS FALSE
        AND NOT coalesce(aqc.aqc_override, FALSE)
),
unreturned_push AS (
    SELECT f.interview_name, max(tp.sftp_upload_timestamp) AS newest_unreturned_push
    FROM interview_file f
    JOIN transcribeme.wav_conversion wc ON wc.wc_source_path = f.interview_file
    JOIN transcribeme.transcribeme_push tp ON tp.transcription_source_path = wc.wc_destination_path
    WHERE NOT EXISTS (
        SELECT 1 FROM transcribeme.transcribeme_pull pull
        WHERE pull.transcription_destination_path = tp.transcription_destination_path
    )
    GROUP BY f.interview_name
),
-- Audio files by crawler role, primary non-duplicate parts only (as 21_qc_interview_audio)
audio_files AS (
    SELECT
        ip.interview_name,
        count(*) AS n_audio,
        count(*) FILTER (WHERE ifi.interview_file_tags LIKE '%combined%') AS n_combined_audio,
        count(*) FILTER (WHERE ifi.interview_file_tags LIKE '%participant%') AS n_participant_audio,
        count(*) FILTER (WHERE ifi.interview_file_tags LIKE '%interviewer%') AS n_interviewer_audio
    FROM interview_parts ip
    JOIN interview_files ifi ON ifi.interview_path = ip.interview_path
    WHERE NOT coalesce(ifi.ignored, FALSE)
        AND ip.is_primary AND NOT ip.is_duplicate
        AND ifi.interview_file_tags LIKE '%audio%'
    GROUP BY ip.interview_name
),
-- Transcript is the deliverable: combined audio -> wav -> audio_qc -> push -> pull -> transcript_files
stage AS (
    SELECT
        m.*,
        coalesce(af.n_audio, 0) AS n_audio,
        coalesce(af.n_combined_audio, 0) AS n_combined_audio,
        coalesce(af.n_participant_audio, 0) AS n_participant_audio,
        coalesce(af.n_interviewer_audio, 0) AS n_interviewer_audio,
        t.interview_name IS NOT NULL AS transcript_imported,
        fq.interview_name IS NOT NULL AS audio_failed_qc,
        up.newest_unreturned_push
    FROM matched m
    LEFT JOIN audio_files af ON af.interview_name = m.interview_name
    LEFT JOIN transcribed t ON t.interview_name = m.interview_name
    LEFT JOIN audio_failed_qc fq ON fq.interview_name = m.interview_name
    LEFT JOIN unreturned_push up ON up.interview_name = m.interview_name
),
state AS (
    SELECT
        stage.*,
        ac.audio_category,
        CASE
            WHEN stage.interview_name IS NULL AND uc.category = 'upstream_issue' THEN 'upstream_issue'
            WHEN stage.interview_name IS NULL THEN 'unmatched'
            WHEN transcript_imported THEN 'completed'
            WHEN audio_failed_qc THEN 'failed_qc'
            -- Measured once (2026-12-18): unreturned pushes are either <60 days or >180 days old
            WHEN newest_unreturned_push > now() - interval '60 days' THEN 'awaiting_transcribeme'
            WHEN newest_unreturned_push IS NOT NULL THEN 'stuck_transcribeme'
            WHEN ac.audio_category IN ('multiple_combined', 'unrecognized_audio') THEN 'audio_to_select'
            WHEN ac.audio_category = 'separate_tracks' THEN 'tracks_to_combine'
            WHEN ac.audio_category IS NOT NULL THEN 'incomplete_recording'
            ELSE 'stuck_in_pipeline'
        END AS state,
        n_candidates > 1 AS ambiguous
    FROM stage
    -- The QC runner only takes an interview with exactly one combined file; otherwise, the audio it does have.
    -- First match wins: multiple_combined > separate_tracks > one_track > unrecognized_audio > no_audio.
    CROSS JOIN LATERAL (
        SELECT CASE
            WHEN n_combined_audio = 1 THEN NULL
            WHEN n_combined_audio > 1 THEN 'multiple_combined'
            WHEN n_participant_audio > 0 AND n_interviewer_audio > 0 THEN 'separate_tracks'
            WHEN n_participant_audio > 0 OR n_interviewer_audio > 0 THEN 'one_track'
            WHEN n_audio > 0 THEN 'unrecognized_audio'
            ELSE 'no_audio'
        END AS audio_category
    ) ac
    LEFT JOIN unmatched_category uc ON uc.interview_name = stage.expected_name
)
`;

// Runsheets marked missing and interviews no runsheet claims are counted per site
// and type but kept out of `expected`, so they never move the completion rate.
const STATUS_QUERY = `
WITH
${STATE_CTES},
site_state AS (
    SELECT
        study_id,
        interview_type,
        count(*)::int AS expected,
        count(*) FILTER (WHERE state = 'completed')::int AS completed,
        count(*) FILTER (WHERE state = 'awaiting_transcribeme')::int AS awaiting_transcribeme,
        count(*) FILTER (WHERE state = 'stuck_transcribeme')::int AS stuck_transcribeme,
        count(*) FILTER (WHERE state = 'stuck_in_pipeline')::int AS stuck_in_pipeline,
        count(*) FILTER (WHERE state = 'failed_qc')::int AS failed_qc,
        count(*) FILTER (WHERE state = 'unmatched')::int AS unmatched,
        count(*) FILTER (WHERE state = 'upstream_issue')::int AS upstream_issue,
        count(*) FILTER (WHERE state = 'audio_to_select')::int AS audio_to_select,
        count(*) FILTER (WHERE state = 'tracks_to_combine')::int AS tracks_to_combine,
        count(*) FILTER (WHERE state = 'incomplete_recording')::int AS incomplete_recording,
        count(*) FILTER (WHERE ambiguous)::int AS ambiguous_match,
        count(*) FILTER (WHERE manual_match)::int AS manually_matched
    FROM state
    GROUP BY study_id, interview_type
),
-- Interview type and field prefix of each runsheet form (as 8_import_expected_interviews)
runsheet AS (
    SELECT fd.study_id, f.interview_type, f.prefix, fd.form_data
    FROM form_data fd
    CROSS JOIN LATERAL (
        SELECT
            CASE fd.form_name WHEN 'speech_sampling_run_sheet' THEN 'open' ELSE 'psychs' END AS interview_type,
            CASE fd.form_name WHEN 'speech_sampling_run_sheet' THEN 'chrspeech' ELSE 'chrpsychs_av' END AS prefix
    ) f
    WHERE fd.form_name IN ('speech_sampling_run_sheet', 'psychs_av_recording_run_sheet')
),
declared_missing AS (
    SELECT study_id, interview_type, count(*)::int AS declared_missing
    FROM runsheet
    WHERE form_data->>(prefix || '_missing') = '1'
    GROUP BY study_id, interview_type
),
-- Runsheets neither declared missing nor expected (see 8_import_expected_interviews): upload not confirmed, or no date
not_uploaded AS (
    SELECT study_id, interview_type, count(*)::int AS not_uploaded
    FROM runsheet
    WHERE coalesce(form_data->>(prefix || '_missing'), '') <> '1'
        AND NOT (
            coalesce(form_data->>(prefix || '_upload') = '1', FALSE)
            AND form_data->>(prefix || '_interview_date') IS NOT NULL
        )
    GROUP BY study_id, interview_type
),
-- Interviews within ±10 days of a same-type runsheet, whether or not that runsheet matched them
near_runsheet AS (
    SELECT DISTINCT i.interview_name
    FROM interviews i
    JOIN interview_parts ip ON ip.interview_name = i.interview_name
    JOIN expected_interviews e
        ON e.subject_id = i.subject_id
        AND e.study_id = i.study_id
        AND e.expected_interview_type = i.interview_type
    WHERE abs(e.expected_interview_day - ip.interview_day) <= 10
),
-- Imported interviews no runsheet claims (same rule as /issues/noRunsheet)
no_runsheet AS (
    SELECT i.study_id, i.interview_type, count(*)::int AS no_runsheet
    FROM interviews i
    WHERE NOT EXISTS (SELECT 1 FROM near_runsheet nr WHERE nr.interview_name = i.interview_name)
        AND NOT EXISTS (SELECT 1 FROM manual_link ml WHERE ml.interview_name = i.interview_name)
    GROUP BY i.study_id, i.interview_type
),
groups AS (
    SELECT study_id, interview_type FROM site_state
    UNION SELECT study_id, interview_type FROM declared_missing
    UNION SELECT study_id, interview_type FROM no_runsheet
    UNION SELECT study_id, interview_type FROM not_uploaded
)
SELECT
    s.study_id AS site,
    s.interview_type,
    coalesce(ss.expected, 0) AS expected,
    coalesce(ss.completed, 0) AS completed,
    coalesce(ss.awaiting_transcribeme, 0) AS awaiting_transcribeme,
    coalesce(ss.stuck_transcribeme, 0) AS stuck_transcribeme,
    coalesce(ss.stuck_in_pipeline, 0) AS stuck_in_pipeline,
    coalesce(ss.failed_qc, 0) AS failed_qc,
    coalesce(ss.unmatched, 0) AS unmatched,
    coalesce(ss.upstream_issue, 0) AS upstream_issue,
    coalesce(ss.audio_to_select, 0) AS audio_to_select,
    coalesce(ss.tracks_to_combine, 0) AS tracks_to_combine,
    coalesce(ss.incomplete_recording, 0) AS incomplete_recording,
    coalesce(dm.declared_missing, 0) AS declared_missing,
    coalesce(nr.no_runsheet, 0) AS no_runsheet,
    coalesce(nu.not_uploaded, 0) AS not_uploaded,
    coalesce(ss.ambiguous_match, 0) AS ambiguous_match,
    coalesce(ss.manually_matched, 0) AS manually_matched
FROM groups s
LEFT JOIN site_state ss USING (study_id, interview_type)
LEFT JOIN declared_missing dm USING (study_id, interview_type)
LEFT JOIN not_uploaded nu USING (study_id, interview_type)
LEFT JOIN no_runsheet nr USING (study_id, interview_type)
ORDER BY s.study_id, s.interview_type
`;

// $1 optionally restricts to one site.
const UNMATCHED_QUERY = `
WITH
${MATCH_CTES},
${UNMATCHED_CTES}
SELECT
    interview_name AS expected_name,
    study_id AS site,
    subject_id,
    expected_interview_type AS interview_type,
    event_name,
    expected_interview_date::date::text AS expected_date,
    expected_interview_day AS expected_day,
    category,
    coalesce(same_type_interview, other_type_interview) AS candidate_interview,
    coalesce(same_type_offset, other_type_offset)::int AS candidate_offset_days
FROM unmatched_category
WHERE $1::text IS NULL OR study_id = $1
ORDER BY study_id, subject_id, expected_interview_day
`;

// Each expected interview held up by its audio files (the three audio states), by the audio it does have.
// $1 optionally restricts to one site.
const NO_SINGLE_COMBINED_QUERY = `
WITH
${STATE_CTES}
SELECT
    expected_name,
    interview_name,
    study_id AS site,
    subject_id,
    interview_type,
    audio_category AS category,
    n_combined_audio::int,
    n_participant_audio::int,
    n_interviewer_audio::int,
    n_audio::int
FROM state
WHERE state IN ('audio_to_select', 'tracks_to_combine', 'incomplete_recording')
    AND ($1::text IS NULL OR study_id = $1)
ORDER BY study_id, subject_id, interview_name
`;

const SITE_JOURNAL_QUERY = `
SELECT
    study_id AS site,
    count(*)::int AS journals,
    count(DISTINCT subject_id)::int AS subjects_with_journals
FROM audio_journals
GROUP BY study_id
ORDER BY study_id
`;

// Recording dates, not arrival times: a stale date means raw data has stopped reaching the crawler
const NEWEST_RECORDINGS_QUERY = `
SELECT
    (SELECT max(interview_datetime)::date::text FROM interview_parts) AS interview,
    (SELECT max(aj_datetime)::date::text FROM audio_journals) AS journal
`;

// Each query scans every expected interview, and this is a summary, not a live board.
// Staff fixes (e.g. a runsheet link) show up once the cached copy expires.
// Each cache key includes its query, so a changed query never reads a copy cached by the old one.
const CACHE_SECONDS = 3 * 60 * 60;

export class StatusSummary {
    static get = unstable_cache(
        async (): Promise<StatusSummaryData> => {
            const connection = getConnection();

            const [statusResult, journalsResult, newestResult] = await Promise.all([
                connection.query<StatusRow>(STATUS_QUERY),
                connection.query<SiteJournalRow>(SITE_JOURNAL_QUERY),
                connection.query<NewestRecordings>(NEWEST_RECORDINGS_QUERY),
            ]);

            return {
                rows: statusResult.rows,
                journals: journalsResult.rows,
                newest_recordings: newestResult.rows[0],
            };
        },
        ['status-summary', STATUS_QUERY],
        { revalidate: CACHE_SECONDS },
    );

    static getUnmatched = unstable_cache(
        async (study_id?: string): Promise<UnmatchedRow[]> => {
            const connection = getConnection();

            const result = await connection.query<UnmatchedRow>(UNMATCHED_QUERY, [study_id ?? null]);
            return result.rows;
        },
        ['status-unmatched', UNMATCHED_QUERY],
        { revalidate: CACHE_SECONDS },
    );

    static getNoSingleCombined = unstable_cache(
        async (study_id?: string): Promise<NoSingleCombinedRow[]> => {
            const connection = getConnection();

            const result = await connection.query<NoSingleCombinedRow>(NO_SINGLE_COMBINED_QUERY, [study_id ?? null]);
            return result.rows;
        },
        ['status-no-single-combined', NO_SINGLE_COMBINED_QUERY],
        { revalidate: CACHE_SECONDS },
    );
}
