// Builds dist/Lupus.apk. Needs a JDK (17 or newer) and the Android SDK.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..'), android = path.join(root, 'android'), win = process.platform === 'win32';
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, 'C:/Android/sdk', path.join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk')].find((p) => p && fs.existsSync(p));
if (!sdk) throw new Error('Android SDK not found: set ANDROID_HOME');
fs.writeFileSync(path.join(android, 'local.properties'), `sdk.dir=${sdk.replaceAll('\\', '/')}\n`);
const r = spawnSync(win ? '.\\gradlew.bat' : './gradlew', ['--console=plain', '-q', 'assembleRelease'], { cwd: android, stdio: 'inherit', shell: win }); // .bat files need a shell
if (r.status) process.exit(r.status);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.copyFileSync(path.join(android, 'app/build/outputs/apk/release/app-release.apk'), path.join(root, 'dist/Lupus.apk'));
console.log('dist/Lupus.apk  ' + (fs.statSync(path.join(root, 'dist/Lupus.apk')).size / 1024).toFixed(0) + ' KB');
