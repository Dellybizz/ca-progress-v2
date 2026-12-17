import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// Unmodified OpenCloud Web release and OpenCloud theme. Configuration is
// served separately by CA Progress, and contains no secrets.
const archiveUrl = 'https://github.com/opencloud-eu/web/releases/download/v9.0.0/web.tar.gz';
const archiveChecksum = 'd89751305cb9703c158f4fc30a00fb8e0a71872768039e2339cf8ce82211b334';
const themeFiles = {
  'theme.json':'32999bbd9f1a6c1670f3b5957be8adf4bf84f44d',
  'assets/favicon.svg':'08f2fecc5de15e80f28a9832fd326eade227558c',
  'assets/logo-lilac-mobile.svg':'54675e6071417996d042a18effd2862171f0229b',
  'assets/logo-lilac.svg':'c8e40ea36439d9e12974f9fb017a62e848c8653e',
  'assets/logo-petrol-mobile.svg':'0d3711dd0b23edc3705ee753194560d5aeda68c3',
  'assets/logo-petrol.svg':'7d7fb04c11a360a943a11e795f5b35fac3acceb3'
};
const destination = resolve('public/my-files-2/app');
const parent = dirname(destination);
mkdirSync(parent,{recursive:true});
const temporary = mkdtempSync(join(parent,'.opencloud-'));
const downloadDirectory = mkdtempSync(join(tmpdir(),'ca-opencloud-download-'));
function download(url,path,accept) {
  execFileSync('curl',['--fail','--silent','--show-error','--location','--max-time','90',
    ...(accept?['--header',`Accept: ${accept}`]:[]),'--output',path,url],{stdio:'inherit'});
}
try {
  const archive = join(downloadDirectory,'web.tar.gz');
  download(archiveUrl,archive);
  if (createHash('sha256').update(readFileSync(archive)).digest('hex') !== archiveChecksum) {
    throw new Error('OpenCloud Web archive checksum mismatch.');
  }
  execFileSync('tar',['-xzf',archive,'-C',temporary],{stdio:'inherit'});
  for (const [path,hash] of Object.entries(themeFiles)) {
    const file = join(temporary,'themes','opencloud',path);
    mkdirSync(dirname(file),{recursive:true});
    const url = 'https://raw.githubusercontent.com/opencloud-eu/opencloud/main/services/web/assets/themes/opencloud/'+path;
    download(url,file);
    const bytes = readFileSync(file);
    if (createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') !== hash) {
      throw new Error(`OpenCloud theme checksum mismatch: ${path}`);
    }
  }
  rmSync(destination,{recursive:true,force:true});
  renameSync(temporary,destination);
  console.log('Verified and staged OpenCloud Web v9.0.0 without modifying the released interface.');
} finally {
  rmSync(temporary,{recursive:true,force:true});
  rmSync(downloadDirectory,{recursive:true,force:true});
}
