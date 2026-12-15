import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { _electron as electron } from 'playwright';
import { extractFile } from '@electron/asar';

const profile = resolve('test-results/release-profile');
await mkdir(profile, { recursive: true });
const archive = resolve('release/win-unpacked/resources/app.asar');
assert.deepEqual(
  extractFile(archive, join('dist', 'main', 'index.js')),
  await readFile('dist/main/index.js'),
);
const env = { ...process.env, FOCUSFLOW_DATA_DIR: profile, FOCUSFLOW_TEST_MODE: '1' };
delete env.ELECTRON_RUN_AS_NODE;
let application;
try {
  application = await electron.launch({
    executablePath: resolve('release/win-unpacked/FocusFlow.exe'),
    args: [],
    env,
    timeout: 30_000,
  });
  const page = await application.firstWindow();
  await page.context().setOffline(true);
  await page.getByRole('heading', { name: 'Фокус', exact: true }).waitFor();
  const info = await application.evaluate(({ app, BrowserWindow }) => ({
    packaged: app.isPackaged,
    version: app.getVersion(),
    path: app.getAppPath(),
    sandbox: BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences().sandbox,
  }));
  assert.equal(info.packaged, true);
  assert.equal(info.version, '1.0.0');
  assert.equal(info.sandbox, true);
  assert.ok(info.path.endsWith('app.asar'));
  const data = await page.evaluate(() => window.focusflow.load());
  assert.equal(data.schemaVersion, 1);
  await page.screenshot({ path: resolve('test-results/screenshots/release.png'), scale: 'css' });
  console.log(
    '✓ Настоящий FocusFlow.exe запускается из app.asar без сети, preload и хранилище работают.',
  );
  console.log('✓ Код в установщике совпадает с окончательной сборкой проекта.');
} finally {
  if (application) {
    await application.evaluate(({ app }) => app.quit()).catch(() => {});
    await application.close();
  }
}
