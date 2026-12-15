// Drives the real desktop app (Tauri, Rust + WebView2) through its main scenarios.
// The app runs with an isolated profile; Playwright attaches to its WebView2 over CDP.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const exe = resolve('src-tauri/target/release/focusflow.exe');
const directory = resolve('test-results/desktop-profile');
const port = 9333;
await mkdir(directory, { recursive: true });
await mkdir(resolve('test-results/screenshots'), { recursive: true });
const errors = [];
let child;
let browser;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function launch() {
  child = spawn(exe, [], {
    env: {
      ...process.env,
      FOCUSFLOW_DATA_DIR: directory,
      // The same flags as tauri.conf.json, plus the debugging port for this test.
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required --remote-debugging-port=${port}`,
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60 && !browser; i++) {
    await sleep(500);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => undefined);
  }
  assert.ok(browser, 'WebView2 не открыл порт отладки');
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    page = browser
      .contexts()
      .flatMap((context) => context.pages())
      .find((p) => p.url().startsWith('http://tauri.localhost'));
    if (!page) await sleep(250);
  }
  assert.ok(page, 'Окно приложения не найдено');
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

const invoke = (page, command, args) =>
  page.evaluate(
    ([command, args]) => window.__TAURI_INTERNALS__.invoke(command, args),
    [command, args],
  );
const state = (page) => invoke(page, 'load');
const windowState = (page, query) => invoke(page, `plugin:window|${query}`, { label: 'main' });

async function quit() {
  await browser?.close().catch(() => {});
  browser = undefined;
  if (child && child.exitCode === null) {
    const exited = new Promise((done) => child.once('exit', done));
    child.kill();
    await exited;
  }
  await sleep(800);
}

try {
  let page = await launch();
  const initial = await state(page);
  // Repeatable run: this is a dedicated test profile, never user data.
  for (const task of initial.tasks)
    await invoke(page, 'dispatch', { action: { type: 'tasks/delete', id: task.id } });
  await invoke(page, 'dispatch', { action: { type: 'settings/reset' } });
  await invoke(page, 'dispatch', { action: { type: 'timer/reset' } });

  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  assert.equal(await page.evaluate(() => typeof window.process), 'undefined');
  await assert.rejects(invoke(page, 'dispatch', { action: { type: 'shell/exec' } }));
  await assert.rejects(invoke(page, 'plugin:fs|read_file', { path: 'C:/Windows/win.ini' }));
  await assert.rejects(invoke(page, 'plugin:window|set_size', { label: 'main' }));
  console.log('✓ Изоляция: только свои команды, проверка действий и прав окна');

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
    if (title === 'Встреча с командой') {
      // The time is set on the glass reels (GlassDateReel), not in a native time field.
      await page.getByRole('button', { name: /^Время:/ }).click();
      await page.getByRole('spinbutton', { name: 'час' }).focus();
      await page.keyboard.type('14');
      await page.getByRole('spinbutton', { name: 'минута' }).focus();
      await page.keyboard.type('00');
      await page.getByRole('button', { name: 'Готово', exact: true }).click();
      await page.getByRole('button', { name: 'Время: 14:00' }).waitFor();
    }
    await page.getByRole('button', { name: 'Добавить задачу', exact: true }).last().click();
    await page.locator('[data-slot="dialog-content"]').waitFor({ state: 'hidden' });
  }
  assert.equal(
    (await state(page)).tasks.find((t) => t.title === 'Встреча с командой').time,
    '14:00',
  );
  await page.getByRole('checkbox', { name: 'Отметить выполненной: Подготовить отчёт' }).click();
  assert.equal((await state(page)).tasks.filter((task) => task.completed).length, 1);
  await page.getByRole('button', { name: 'План на неделю', exact: true }).click();
  await page.getByRole('textbox', { name: 'Что запланируем?' }).fill('Составить план на неделю');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await page.locator('[data-slot="dialog-content"]').waitFor({ state: 'hidden' });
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
  await page.locator('[data-slot="dialog-content"]').waitFor({ state: 'hidden' });
  const moved = await state(page);
  const movedTasks = moved.tasks.filter((task) => !task.completed);
  assert.equal(new Set(movedTasks.map((task) => task.date)).size, 1);
  assert.notEqual(movedTasks[0].date, moved.tasks.find((task) => task.completed).date);
  // Return the fixture tasks to today for the reference screenshot.
  for (const task of movedTasks)
    await invoke(page, 'dispatch', {
      action: {
        type: 'tasks/save',
        task: { ...task, date: moved.tasks.find((task) => task.completed).date },
      },
    });
  await page.getByRole('button', { name: 'Предыдущий день', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить задачу', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Что запланируем?' })
    .fill('Временная задача для проверки удаления');
  await page.getByRole('button', { name: 'Добавить задачу', exact: true }).last().click();
  await page.locator('[data-slot="dialog-content"]').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: 'Временная задача для проверки удаления', exact: true })
    .click();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await page.locator('[data-slot="dialog-content"]').waitFor({ state: 'hidden' });
  assert.equal((await state(page)).tasks.length, 4);
  console.log('✓ Drag and Drop, доступное изменение порядка, перенос невыполненных и удаление');

  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await page.getByLabel('Продолжительность работы', { exact: true }).fill('30');
  await page.getByLabel('Продолжительность работы', { exact: true }).press('Tab');
  assert.equal((await state(page)).settings.pomodoro.focusMinutes, 30);
  await page.getByRole('radio', { name: 'Фон', exact: true }).click();
  await page.getByRole('switch', { name: 'Плавные анимации' }).click();
  assert.equal((await state(page)).settings.appearance.animations, false);
  await page.getByRole('radio', { name: 'Система', exact: true }).click();
  await page.getByRole('switch', { name: 'Поверх остальных окон' }).click();
  assert.equal((await state(page)).settings.app.alwaysOnTop, true);
  assert.equal(await windowState(page, 'is_always_on_top'), true);
  await page.getByRole('switch', { name: 'Поверх остальных окон' }).click();
  assert.equal((await state(page)).settings.app.alwaysOnTop, false);
  assert.equal(await windowState(page, 'is_always_on_top'), false);
  await page.getByRole('radio', { name: 'Фон', exact: true }).click();
  await page.getByRole('button', { name: 'Тишина леса' }).click();
  assert.equal((await state(page)).settings.appearance.background, 'forest');
  await page.getByRole('button', { name: 'Уютный вечер' }).click();
  await page.screenshot({ path: resolve('test-results/screenshots/settings.png'), scale: 'css' });
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  console.log('✓ Автосохранение настроек, окно поверх остальных и смена фона');

  const saved = await state(page);
  await quit();
  page = await launch();
  const restored = await state(page);
  assert.deepEqual(restored.tasks, saved.tasks);
  assert.deepEqual(restored.settings, saved.settings);
  assert.equal(restored.hydration.nextAt, saved.hydration.nextAt);
  console.log('✓ Хранилище на Rust: задачи, настройки и вода после перезапуска');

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
  // Sounds play without a gesture (a phase ends while nobody touches the window).
  for (const kind of ['focus', 'water']) {
    await page.evaluate(async (kind) => {
      const audio = new Audio(`./assets/${kind}.wav`);
      audio.volume = 0;
      await audio.play();
      audio.pause();
    }, kind);
  }
  await page.getByRole('button', { name: 'Напомнить через 10 мин' }).click();
  assert.equal((await state(page)).hydration.active, false);
  const until = (await state(page)).hydration.nextAt - Date.now();
  assert.ok(until > 599_000 && until <= 600_000);
  console.log('✓ Активное напоминание, звуки и откладывание воды на 10 минут');

  await page.setViewportSize({ width: 920, height: 680 });
  await page.waitForTimeout(600);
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
  const deadline = (await state(page)).timer.endsAt;
  await page.getByRole('button', { name: 'Свернуть окно', exact: true }).click();
  await page.waitForTimeout(1100);
  assert.equal((await state(page)).timer.endsAt, deadline);
  assert.equal((await state(page)).timer.running, true);
  await page.getByRole('button', { name: 'Закрыть окно', exact: true }).click();
  await page.waitForTimeout(500);
  assert.equal(await windowState(page, 'is_visible'), false);
  assert.equal(child.exitCode, null, 'Приложение должно остаться в трее');
  assert.deepEqual(errors, [], `Ошибки renderer: ${errors.join('\n')}`);
  console.log('✓ Компактное окно, сворачивание, закрытие в трей, без ошибок renderer и ресурсов');
  await quit();
  console.log('\nВсе проверки настоящего приложения Tauri пройдены.');
} catch (error) {
  const page = browser?.contexts().flatMap((context) => context.pages())[0];
  await page?.screenshot({ path: resolve('test-results/screenshots/failure.png') }).catch(() => {});
  await quit().catch(() => {});
  console.error(error);
  process.exitCode = 1;
}
