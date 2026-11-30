import NoSingleCombinedIndex from '@/components/domain/status/NoSingleCombinedIndex';
import { StatusSummary } from '@/lib/models/StatusSummary';

// Query Postgres per request, never at build time
export const dynamic = 'force-dynamic';

export default async function Page() {
    return <NoSingleCombinedIndex rows={await StatusSummary.getNoSingleCombined()} />;
}
