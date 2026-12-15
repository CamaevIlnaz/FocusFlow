# Ресурсы FocusFlow

Изображения созданы встроенным инструментом `image_gen.imagegen` (навык imagegen). CLI/API не использовались. Результаты скопированы в проект и входят в офлайн-сборку. Внешние изображения и шрифты из сети не загружаются.

## Основной фон

Файл: `public/assets/cozy-desk.png`.

Референс: предоставленное пользователем изображение «Уютный рабочий стол с задачами и водой.png». Встроенный инструмент удалил из сцены окно и весь интерфейс, восстановив пейзаж. Таймер, карточки и кнопки в приложении — отдельные интерактивные компоненты React.

Использованный промпт:

> Use case: precise-object-edit. Asset type: background photograph for a real desktop focus application. Input image is an edit target and visual atmosphere reference. Remove COMPLETELY the large dark application window and EVERY UI element, text, timer circle, cards, buttons, water glass and borders from the image. Inpaint the real room behind them: a rain-speckled large window with a misty mountain pine forest at dusk, and a warm wooden desk below. Preserve the cozy photorealistic sleeping ginger cat on chunky knit blanket in the lower left, antique books and steaming dark coffee mug beside it, trailing ivy down upper left, warm amber light from left. Same wide 3:2 composition and camera. Most of center and right should show dark quiet blue gray rain-window and forest without distracting high contrast details, suitable for placing separately coded live UI over it. Natural cinematic photographic quality. No screens, no app panels, absolutely no text, numbers, icons, UI or watermark.

### Передний план (кот и кружка)

Файл: `public/assets/cozy-desk-front.png` — тот же кадр 1536 × 1024, прозрачный везде, кроме спящего кота, пледа, кружки с паром и подставки. Приложение кладёт его поверх панелей точно на фон (`scene` в `src/shared/backgrounds.ts`), поэтому кот и кружка стоят перед окном приложения, а панели начинаются у кружки.

Вырезано локально библиотекой [rembg](https://github.com/danielgatis/rembg): кот и кружка — моделью BiRefNet (general-lite), пар — ISNet, плед и подставка — SAM (ViT-B) по точкам. Маски объединены, швы между котом и пледом закрыты морфологией, края пледа смягчены на 0,7 px.

## Дополнительный фон

Файл: `public/assets/forest.png`.

Использованный промпт:

> Use case: photorealistic-natural. Asset type: alternative full-window background for a calm productivity desktop app. Wide landscape photograph of a misty evergreen mountain forest across a still alpine lake, viewed through a rain-streaked cabin window at blue hour, a small warm amber reflection along a dark wood windowsill at bottom. Moody slate blue and deep pine green with gentle warm light on the far left edge. Quiet uncluttered composition, dark enough for placing live app panels on top, subtle natural photographic detail. No people, no text, no interfaces, no graphics, no watermark. Landscape 3:2.

## Стакан воды

Файл: `public/assets/water-glass.png`, прозрачный фон (alpha).

Использованный промпт:

> Use case: background-extraction. Asset type: transparent product image for the water reminder card of a desktop app. The input is a visual reference only; produce an isolated photorealistic tall slightly tapered clear cylindrical drinking glass 70 percent full of cool pale blue water, matching the glass shown in the upper right card of the reference. Include realistic water surface with small waves, crisp thin light blue rim, transparent glass refraction, a few tiny bubbles and water droplets, cool soft blue rim light and natural highlights. The entire glass must be visible from top rim to base, upright, centered, straight-on with slight view from above. Single glass only. Genuine transparent alpha background, no rectangular backdrop, no scene, no card, no UI, no text, no decorations, no heavy black shadow, no outline illustration. High quality photographic glass, not a vector drawing.

## Значки и звуки

`public/assets/icon.svg` и SVG помидора написаны вручную. Остальные иконки — Lucide React (ISC). `scripts/create-assets.mjs` создаёт PNG/ICO значка приложения и два коротких WAV-сигнала из синусоидальных нот. У них нет внешних звуковых или графических источников.

Скриншоты в `docs/screenshots` сняты с настоящего окна Electron с тестовыми задачами в отдельном профиле.
