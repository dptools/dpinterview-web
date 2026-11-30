import UnmatchedIndex from '@/components/domain/status/UnmatchedIndex';
import { StatusSummary } from '@/lib/models/StatusSummary';

// Query Postgres per request, never at build time
export const dynamic = 'force-dynamic';

export default async function Page() {
    return <UnmatchedIndex rows={await StatusSummary.getUnmatched()} />;
}
