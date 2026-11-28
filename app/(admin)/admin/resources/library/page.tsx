import Link from 'next/link';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {listManagedResources} from '@/lib/resources/curated-service';
import {CuratedResourceAdmin} from '@/components/resources/curated-resource-admin';

export const dynamic = 'force-dynamic';
export default async function ResourceLibraryAdminPage() {
  await requireAdminPageCapability('resources.configure');
  return <><Link className="ui-button" href="/admin/resources/questions">Question Bank</Link><CuratedResourceAdmin resources={await listManagedResources()}/></>;
}
