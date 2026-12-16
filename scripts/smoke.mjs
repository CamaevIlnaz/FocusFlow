import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { _electron as electron } from 'playwright';

const directory = resolve('test-results/desktop-profile');
await mkdir(directory, { recursive: true });
await mkdir(resolve('test-results/screenshots'), { recursive: true });
let application;
const errors = [];
const env = {
  ...process.env,
  FOCUSFLOW_DATA_DIR: directory,
  FOCUSFLOW_TEST_MODE: '1',
  NODE_ENV: 'production',
};
delete env.ELECTRON_RUN_AS_NODE;
async function launch() {
  application = await electron.launch({
    args: [
      '.',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-timer-throttling',
    ],
    env,
    timeout: 30_000,
  });
  const page = await application.firstWindow();
  await application.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(1360, 900),
  );
  await application.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].showInactive(),
  );
  await page.context().setOffline(true);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) =>
    errors.push(`${request.url()}: ${request.failure()?.errorText}`),
  );
  await page.getByRole('heading', { name: 'Фокус', exact: true }).waitFor();
  return page;
}
async function state(page) {
  return page.evaluate(() => window.focusflow.load());
}
async function quit() {
  await application.evaluate(({ app }) => app.quit());
  await application.close();
}
try {
  let page = await launch();
  const initial = await state(page);
  // Repeatable smoke run: this is a dedicated test profile, never user data.
  for (const task of initial.tasks)
    await page.evaluate((id) => window.focusflow.dispatch({ type: 'tasks/delete', id }), task.id);
  await page.evaluate(() => window.focusflow.dispatch({ type: 'settings/reset' }));
  await page.evaluate(() => window.focusflow.dispatch({ type: 'timer/reset' }));
  const security = await application.evaluate(({ BrowserWindow }) => {
    const prefs = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
    return {
      sandbox: prefs.sandbox,
      contextIsolation: prefs.contextIsolation,
      nodeIntegration: prefs.nodeIntegration,
    };
  });
  assert.deepEqual(security, { sandbox: true, contextIsolation: true, nodeIntegration: false });
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  console.log('✓ Изоляция renderer, preload и sandbox');

  await page.getByRole('button', { name: 'Запустить таймер', exact: true }).click();
  assert.equal((await state(page)).timer.running, true);
  await page.getByRole('button', { name: 'Приостановить таймер' }).click();
  assert.equal((await state(page)).timer.running, false);
  await page.getByRole('button', { name: 'Продолжить таймер' }).click();
  await page.getByRole('button', { name: 'Сбросить таймер' }).click();
  assert.equal((await state(page)).timer.remainingMs, 1_500_000);
  await page.getByRole('button', { name: 'Пропустить текущий этап' }).click();
  await page.getByRole('heading', { name: 'Короткий отдых', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Пропустить текущий этап' }).click();
  await page.getByRole('heading', { name: 'Фокус', exact: true }).waitFor();
  console.log('✓ Запуск, пауза, продолжение, сброс и пропуск этапов');

  await page.getByRole('button', { name: /^(Выпить сейчас|Выпито)$/ }).click();
  assert.ok((await state(page)).hydration.glasses > 0);
  for (const title of [
    'Подготовить отчёт',
    'Встреча с командой',
    'Доработать макеты',
    'План на неделю',
  ]) {
    await page.getByRole('button', { name: 'Добавить задачу', exact: true }).click();
    await page.getByRole('textbox', { name: 'Что запланируем?' }).fill(title);
    if (title === 'Встреча с командой') await page.getByLabel('Время необязательно').fill('14:00');
    await page.getByRole('button', { name: 'Добавить задачу', exact: true }).last().click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
  }
  await page.getByRole('checkbox', { name: 'Отметить выполненной: Подготовить отчёт' }).click();
  assert.equal((await state(page)).tasks.filter((task) => task.completed).length, 1);
  await page.getByRole('button', { name: 'План на неделю', exact: true }).click();
  await page.getByRole('textbox', { name: 'Что запланируем?' }).fill('Составить план на неделю');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.ok((await state(page)).tasks.some((task) => task.title === 'Составить план на неделю'));
  await page.getByRole('button', { name: 'Открыть календарь' }).click();
  await page.getByRole('button', { name: 'Следующий месяц' }).click();
  await page.getByRole('button', { name: 'Вернуться к сегодняшнему дню' }).click();
  await page.getByRole('button', { name: 'Следующий день', exact: true }).click();
  await page.getByRole('heading', { name: 'Пространство для ваших планов' }).waitFor();
  await page.getByRole('button', { name: 'Предыдущий день', exact: true }).click();
  console.log('✓ Создание, редактирование, завершение задач и календарь');

  const mockupTask = page
    .locator('[draggable="true"]')
    .filter({ has: page.getByRole('button', { name: 'Доработать макеты', exact: true }) });
  const meetingTask = page
    .locator('[draggable="true"]')
    .filter({ has: page.getByRole('button', { name: 'Встреча с командой', exact: true }) });
  await mockupTask.dragTo(meetingTask);
  let ordered = (await state(page)).tasks.slice().sort((a, b) => a.order - b.order);
  assert.equal(ordered[1].title, 'Доработать макеты');
  await mockupTask.hover();
  await page.getByRole('button', { name: 'Действия: Доработать макеты', exact: true }).click();
  await page.getByRole('button', { name: 'Переместить ниже', exact: true }).click();
  ordered = (await state(page)).tasks.slice().sort((a, b) => a.order - b.order);
  assert.equal(ordered[1].title, 'Встреча с командой');
  await page.getByRole('button', { name: 'Перенести невыполненные', exact: true }).click();
  await page.getByRole('button', { name: 'Перенести задачи', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const moved = await state(page);
  const movedTasks = moved.tasks.filter((task) => !task.completed);
  assert.equal(new Set(movedTasks.map((task) => task.date)).size, 1);
  assert.notEqual(movedTasks[0].date, moved.tasks.find((task) => task.completed).date);
  // Return the fixture tasks to today for the reference screenshot.
  for (const task of movedTasks)
    await page.evaluate((task) => window.focusflow.dispatch({ type: 'tasks/save', task }), {
      ...task,
      date: moved.tasks.find((task) => task.completed).date,
    });
  await page.getByRole('button', { name: 'Предыдущий день', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить задачу', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Что запланируем?' })
    .fill('Временная задача для проверки удаления');
  await page.getByRole('button', { name: 'Добавить задачу', exact: true }).last().click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: 'Временная задача для проверки удаления', exact: true })
    .click();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal((await state(page)).tasks.length, 4);
  console.log('✓ Drag and Drop, доступное изменение порядка, перенос невыполненных и удаление');

  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await page.getByLabel('Продолжительность работы', { exact: true }).fill('30');
  await page.getByLabel('Продолжительность работы', { exact: true }).press('Tab');
  assert.equal((await state(page)).settings.pomodoro.focusMinutes, 30);
  await page.getByRole('switch', { name: 'Плавные анимации' }).click();
  assert.equal((await state(page)).settings.appearance.animations, false);
  await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  await page.getByRole('switch', { name: 'Поверх остальных окон' }).click();
  assert.equal((await state(page)).settings.app.alwaysOnTop, true);
  assert.equal(
    await application.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].isAlwaysOnTop(),
    ),
    true,
  );
  await page.getByRole('switch', { name: 'Поверх остальных окон' }).click();
  assert.equal((await state(page)).settings.app.alwaysOnTop, false);
  await page.getByRole('button', { name: 'Тишина леса' }).click();
  assert.equal((await state(page)).settings.appearance.background, 'forest');
  await page.getByRole('button', { name: 'Уютный вечер' }).click();
  await page
    .locator('header')
    .filter({ has: page.getByRole('heading', { name: 'Настройки', exact: true }) })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve('test-results/screenshots/settings.png'), scale: 'css' });
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  console.log('✓ Автосохранение настроек и смена фона');

  const saved = await state(page);
  await quit();
  page = await launch();
  const restored = await state(page);
  assert.deepEqual(restored.tasks, saved.tasks);
  assert.deepEqual(restored.settings, saved.settings);
  assert.equal(restored.hydration.nextAt, saved.hydration.nextAt);
  console.log('✓ Electron Store: восстановление задач, настроек и воды после перезапуска');

  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await page.getByLabel('Продолжительность работы', { exact: true }).fill('25');
  await page.getByLabel('Продолжительность работы', { exact: true }).press('Tab');
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await quit();
  const storageFile = resolve(directory, 'focusflow.json');
  const fixture = JSON.parse(await readFile(storageFile, 'utf8'));
  fixture.state.hydration.active = false;
  fixture.state.hydration.nextAt = Date.now() - 1000;
  fixture.state.settings.notifications.enabled = false;
  fixture.state.timer.running = true;
  fixture.state.timer.endsAt = Date.now() + 24 * 60_000 + 37_000;
  await writeFile(storageFile, JSON.stringify(fixture));
  page = await launch();
  await page.getByRole('heading', { name: 'Время выпить воду!' }).waitFor();
  await page.waitForTimeout(3600);
  await page.screenshot({ path: resolve('test-results/screenshots/main.png'), scale: 'css' });
  const cta = await page
    .getByRole('button', { name: 'Приостановить таймер' })
    .evaluate((element) => getComputedStyle(element).backgroundImage);
  assert.ok(cta.includes('linear-gradient'), 'Главная кнопка должна иметь цветной градиент');
  for (const kind of ['focus', 'water']) {
    await page.evaluate(async (kind) => {
      const audio = new Audio(`./assets/${kind}.wav`);
      audio.volume = 0;
      await audio.play();
      audio.pause();
    }, kind);
  }
  const deadline = (await state(page)).timer.endsAt;
  await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  await page.getByRole('button', { name: 'Свернуть окно', exact: true }).click();
  await page.waitForTimeout(1100);
  assert.equal((await state(page)).timer.endsAt, deadline);
  assert.equal((await state(page)).timer.running, true);
  await application.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].restore();
    BrowserWindow.getAllWindows()[0].show();
  });
  await page.getByRole('button', { name: 'Напомнить через 10 мин' }).click();
  assert.equal((await state(page)).hydration.active, false);
  const until = (await state(page)).hydration.nextAt - Date.now();
  assert.ok(until > 599_000 && until <= 600_000);
  console.log('✓ Активное напоминание и откладывание воды на 10 минут');

  await application.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(920, 680),
  );
  await page.screenshot({ path: resolve('test-results/screenshots/compact.png'), scale: 'css' });
  const layout = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  assert.ok(
    layout.scrollWidth <= layout.width && layout.scrollHeight <= layout.height,
    JSON.stringify(layout),
  );

  // The dialog returns disposable fixtures. Import and streaming still use the real preload and main process.
  await page.evaluate(async () => {
    const music = window.focusflow.music;
    for (const track of (await music.load()).tracks) await music.removeTrack(track.id);
  });
  const tone = await readFile('public/assets/focus.wav');
  const wave = Buffer.concat([tone.subarray(0, 44), ...Array(24).fill(tone.subarray(44))]);
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.writeUInt32LE(wave.length - 44, 40);
  const audioFiles = ['Вечер.wav', 'Лес.wav'].map((name) => resolve('test-results', name));
  await Promise.all(audioFiles.map((path) => writeFile(path, wave)));
  await application.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
  }, audioFiles);
  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await page.getByRole('button', { name: 'Загрузить треки' }).click();
  await page.getByRole('button', { name: 'Удалить трек Лес.wav' }).waitFor();
  await Promise.all(audioFiles.map((path) => rm(path)));
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  const musicCard = page.getByRole('region', { name: 'Фоновая музыка' });
  const trackButton = (name) => musicCard.getByRole('button', { name, exact: true });
  await trackButton('Громкость музыки').click();
  await musicCard.getByRole('slider', { name: 'Уровень громкости музыки' }).fill('27');
  assert.equal(await page.evaluate(async () => (await window.focusflow.music.load()).volume), 0.27);
  await page.keyboard.press('Escape');
  await trackButton('Воспроизвести музыку').click();
  const seek = musicCard.getByRole('slider', { name: 'Позиция воспроизведения' });
  await seek.fill('12');
  await page.waitForFunction(
    () => Number(document.querySelector('[aria-label="Позиция воспроизведения"]').value) > 12.1,
  );
  await trackButton('Следующий трек').click();
  await musicCard.getByText('Лес.wav', { exact: true }).waitFor();
  await trackButton('Список треков').click();
  await trackButton('Вечер.wav').click();
  await musicCard.getByText('Вечер.wav', { exact: true }).waitFor();
  await page.waitForFunction(
    () => Number(document.querySelector('[aria-label="Позиция воспроизведения"]').value) > 0,
  );
  const position = Number(await seek.inputValue());
  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await page.getByRole('button', { name: 'Свернуть окно', exact: true }).click();
  await page.waitForFunction(
    (before) =>
      Number(document.querySelector('[aria-label="Позиция воспроизведения"]').value) > before + 0.5,
    position,
  );
  await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore());
  await trackButton('Приостановить музыку').click();
  await trackButton('Воспроизвести музыку').waitFor();
  await trackButton('Список треков').click();
  await page.screenshot({ path: resolve('test-results/screenshots/music.png'), scale: 'css' });
  await page.keyboard.press('Escape');
  const savedMusic = await page.evaluate(() => window.focusflow.music.load());
  await quit();
  page = await launch();
  assert.deepEqual(await page.evaluate(() => window.focusflow.music.load()), savedMusic);
  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await page.getByRole('button', { name: 'Удалить трек Вечер.wav' }).click();
  await page.getByRole('button', { name: 'Удалить трек Вечер.wav' }).waitFor({ state: 'detached' });
  assert.equal(
    await page.evaluate(async () => (await window.focusflow.music.load()).tracks.length),
    1,
  );
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  console.log('✓ Фоновая музыка: импорт, перемотка, плейлист, громкость, фон и восстановление');

  await page.getByRole('button', { name: 'Закрыть окно', exact: true }).click();
  assert.equal(
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
    false,
  );
  await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  // Chromium cancels active range requests when changing a track or disposing the player.
  const unexpected = errors.filter(
    (error) => !/^focusflow-music:\/\/.*: net::ERR_ABORTED$/.test(error),
  );
  assert.deepEqual(unexpected, [], `Ошибки renderer: ${unexpected.join('\n')}`);
  console.log('✓ Компактное окно, закрытие в трей, отсутствие ошибок renderer и ресурсов');
  await quit();
  console.log('\nВсе проверки настоящего приложения Electron пройдены.');
} catch (error) {
  if (application) {
    const pages = application.windows();
    if (pages.length)
      await pages[0]
        .screenshot({ path: resolve('test-results/screenshots/failure.png') })
        .catch(() => {});
    await application.close().catch(() => {});
  }
  console.error(error);
  process.exitCode = 1;
}
