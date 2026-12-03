import PipelineStatus from '@/components/domain/status/PipelineStatus';
import { StatusSummary } from '@/lib/models/StatusSummary';

// Query Postgres per request, never at build time
export const dynamic = 'force-dynamic';

export default async function Page() {
    return <PipelineStatus summary={await StatusSummary.get()} />;
}
