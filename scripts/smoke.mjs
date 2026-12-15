import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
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
  // Online backgrounds (Pexels, Mixkit) cannot load in this offline run: that is expected.
  page.on('requestfailed', (request) => {
    if (/^https:\/\/(images\.pexels\.com|assets\.mixkit\.co)\//.test(request.url())) return;
    errors.push(`${request.url()}: ${request.failure()?.errorText}`);
  });
  await page.getByRole('timer').waitFor();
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
  assert.equal((await state(page)).timer.mode, 'short');
  await page.getByText('Короткий отдых', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Пропустить текущий этап' }).click();
  assert.equal((await state(page)).timer.mode, 'focus');
  await page.getByText('Время концентрации', { exact: true }).waitFor();
  console.log('✓ Запуск, пауза, продолжение, сброс и пропуск этапов');

  // The test profile persists between runs: after 45 minutes the reminder is already active.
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
  await page.getByRole('menuitem', { name: 'Переместить ниже', exact: true }).click();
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
  await page.getByRole('radio', { name: 'Фон', exact: true }).click();
  await page.getByRole('switch', { name: 'Плавные анимации' }).click();
  assert.equal((await state(page)).settings.appearance.animations, false);
  await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  await page.getByRole('radio', { name: 'Система', exact: true }).click();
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
  await page.getByRole('radio', { name: 'Фон', exact: true }).click();
  await page.getByRole('button', { name: 'Тишина леса' }).click();
  assert.equal((await state(page)).settings.appearance.background, 'forest');
  await page.getByRole('button', { name: 'Уютный вечер' }).click();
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
  // The main action is Liquid Glass: the engine has drawn its glass (WebGL2 is available).
  const glass = await page
    .getByRole('button', { name: 'Приостановить таймер' })
    .evaluate((element) => element.hasAttribute('data-glass-ready'));
  assert.ok(glass, 'Главная кнопка должна быть нарисована стеклом Liquid Glass');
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
  await page.getByRole('button', { name: 'Закрыть окно', exact: true }).click();
  assert.equal(
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()),
    false,
  );
  await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  assert.deepEqual(errors, [], `Ошибки renderer: ${errors.join('\n')}`);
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
