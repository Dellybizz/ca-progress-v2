import Link from 'next/link';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {listArchiveCoverage,listCuratedRevisions,listManagedResources} from '@/lib/resources/curated-service';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {AcademicPublicationStatus} from '@/components/resources/academic-publication-status';
import {AcademicPublicationUpload} from '@/components/resources/academic-publication-upload';
import {CuratedResourceAdmin} from '@/components/resources/curated-resource-admin';

export const dynamic = 'force-dynamic';
export default async function ResourceLibraryAdminPage() {
  const actor=await requireAdminPageCapability('resources.configure');
  const [resources,coverage,revisions] = await Promise.all([listManagedResources(),listArchiveCoverage(),listCuratedRevisions()]);
  return <><Link className="ui-button" href="/admin/resources/questions">Question Bank</Link>{hasAdminCapability(actor.role,'academic.publish')&&hasAdminCapability(actor.role,'academic.edit')&&<AcademicPublicationUpload/>}{hasAdminCapability(actor.role,'academic.read')&&
    <AcademicPublicationStatus canRetry={hasAdminCapability(actor.role,'academic.publish')}/>}<CuratedResourceAdmin resources={resources} coverage={coverage} revisions={revisions}/></>;
}
