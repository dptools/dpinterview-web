import UnmatchedSite from '@/components/domain/status/UnmatchedSite';
import { StatusSummary } from '@/lib/models/StatusSummary';

export default async function Page({ params }: { params: Promise<{ study_id: string }> }) {
    const { study_id } = await params;
    return <UnmatchedSite study_id={study_id} rows={await StatusSummary.getUnmatched(study_id)} />;
}
