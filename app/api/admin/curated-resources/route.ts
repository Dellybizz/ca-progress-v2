import {adminAuthorizationStatus, requireAdminCapability} from '@/lib/authorization/server';
import {saveArchiveCoverage,saveCuratedCover,saveCuratedResource,setCuratedState} from '@/lib/resources/curated-service';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' || request.headers.get('x-ca-curated-editor') !== '1') {
    return Response.json({error: 'Invalid request.'}, {status: 403});
  }
  try {
    const actor = await requireAdminCapability('resources.configure');
    if (Number(request.headers.get('content-length')) > 25 * 1024 * 1024) {
      return Response.json({error: 'The upload exceeds the size limit.'}, {status: 413});
    }
    const form = await request.formData();
    const id = String(form.get('id') || '');
    const version = String(form.get('version') || '');
    const file = (key: string) => {
      const value = form.get(key);
      return value instanceof File && value.size ? value : undefined;
    };
    if (form.get('action') === 'coverage') {
      await saveArchiveCoverage(Object.fromEntries(form), actor.user.id);
    } else if (form.get('action') === 'cover') {
      if (form.get('approved') !== 'yes') throw new Error('Confirm the cover is approved for publication.');
      await saveCuratedCover(id, version, String(form.get('kind') || ''), file('cover'), actor.user.id);
    } else if (form.has('state')) {
      if (form.get('state') === 'published' && form.get('approved') !== 'yes') throw new Error('Confirm the files are approved for publication.');
      await setCuratedState(id, version, String(form.get('state')), actor.user.id);
    } else {
      await saveCuratedResource(Object.fromEntries(form), {paper: file('paper'), answer: file('answer')}, actor.user.id, id || undefined, version);
    }
    return Response.json({ok: true});
  } catch (error) {
    const status = adminAuthorizationStatus(error);
    const message = error instanceof Error ? error.message : '';
    const known = /^(Check the|Choose a|Enter a|This resource changed|Upload a|Each PDF|A resource with|Invalid publication|Confirm the)/.test(message);
    if (!status && !known) console.error('Curated resource write failed', error);
    return Response.json({error: status ? 'Access denied.' : known ? message : 'Unable to save the resource.'}, {status: status ?? (known ? 400 : 500)});
  }
}
