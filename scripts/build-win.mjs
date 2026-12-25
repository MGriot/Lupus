// Builds dist/Lupus.exe: this computer's Node plus the server and the page, in a single file.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import * as ResEdit from 'resedit';

const { inject } = createRequire(import.meta.url)('postject');
const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

fs.mkdirSync(at('build'), { recursive: true });
fs.mkdirSync(at('dist'), { recursive: true });
const assets = Object.fromEntries(walk(at('web')).map((f) => [path.relative(at('web'), f).replaceAll('\\', '/'), f]));
fs.writeFileSync(at('build/sea.json'), JSON.stringify({ main: at('server/main.cjs'), output: at('build/sea.blob'), disableExperimentalSEAWarning: true, assets }));
execFileSync(process.execPath, ['--experimental-sea-config', at('build/sea.json')], { stdio: 'inherit' });

// Name and icon first: changing them after the program data is added would break the file.
const exe = ResEdit.NtExecutable.from(fs.readFileSync(process.execPath), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);
const icon = ResEdit.Data.IconFile.from(fs.readFileSync(at('assets/icon.ico')));
for (const g of ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)) {
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icon.icons.map((i) => i.data));
}
const [info] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
const { version } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
info.setFileVersion(version + '.0');
info.setProductVersion(version + '.0');
for (const lang of info.getAllLanguagesForStringValues()) {
  info.setStringValues(lang, { ProductName: 'Lupus', FileDescription: 'Lupus', CompanyName: '', OriginalFilename: 'Lupus.exe', InternalName: 'Lupus' });
}
info.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(at('dist/Lupus.exe'), Buffer.from(exe.generate()));

await inject(at('dist/Lupus.exe'), 'NODE_SEA_BLOB', fs.readFileSync(at('build/sea.blob')), { sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2' });
console.log(`dist/Lupus.exe  ${(fs.statSync(at('dist/Lupus.exe')).size / 1e6).toFixed(0)} MB`);
