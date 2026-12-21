import Link from 'next/link';
import {listVideoPublicationCandidates} from '@/lib/resources/published-videos';
import {PublishedVideoAdmin} from '@/components/resources/published-video-admin';
import styles from '@/components/resources/resource-manager.module.css';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {listArchiveCoverage,listCuratedRevisions,listManagedResources} from '@/lib/resources/curated-service';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {AcademicPublicationStatus} from '@/components/resources/academic-publication-status';
import {AcademicPublicationUpload} from '@/components/resources/academic-publication-upload';
import {CuratedResourceAdmin} from '@/components/resources/curated-resource-admin';

export const dynamic = 'force-dynamic';
export default async function ResourceLibraryAdminPage() {
  const actor=await requireAdminPageCapability('resources.configure');
  const [resources,coverage,revisions,videos] = await Promise.all([listManagedResources(),listArchiveCoverage(),listCuratedRevisions(),listVideoPublicationCandidates()]);
  return <><header className={styles.heading}><h1>Resources Manager</h1><Link href="/admin/resources/questions/uploads">Questions Manager</Link></header>{hasAdminCapability(actor.role,'academic.publish')&&hasAdminCapability(actor.role,'academic.edit')&&<AcademicPublicationUpload/>}{hasAdminCapability(actor.role,'academic.read')&&
    <AcademicPublicationStatus canRetry={hasAdminCapability(actor.role,'academic.publish')}/>}<PublishedVideoAdmin candidates={videos}/><CuratedResourceAdmin resources={resources} coverage={coverage} revisions={revisions}/></>;
}
