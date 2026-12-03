import NoSingleCombinedSite from '@/components/domain/status/NoSingleCombinedSite';
import { StatusSummary } from '@/lib/models/StatusSummary';

export default async function Page({ params }: { params: Promise<{ study_id: string }> }) {
    const { study_id } = await params;
    return <NoSingleCombinedSite study_id={study_id} rows={await StatusSummary.getNoSingleCombined(study_id)} />;
}
