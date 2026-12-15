import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Ellipsis,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass';
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import {
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
} from '@/components/liquid-glass/glass-popover';
import type { Task } from '../../shared/types';
import { dateKey, dayLabel, fromDateKey, shiftDay } from '../../shared/time';
import { useApp } from '../state/store';
import { Calendar } from './Calendar';
import { IconGlassButton, NamedCheckbox, Panel } from './ui';

function FieldLabel({ children, hint }: { children: string; hint?: string }) {
  return (
    <span className="mb-1.5 block px-1 text-[13px] font-medium opacity-75">
      {children} {hint && <span className="font-normal opacity-60">{hint}</span>}
    </span>
  );
}

function TaskDialog({
  open,
  task,
  date,
  onClose,
}: {
  open: boolean;
  task: Task | null;
  date: string;
  onClose: () => void;
}) {
  const dispatch = useApp((s) => s.dispatch);
  const notify = useApp((s) => s.notify);
  const tasks = useApp((s) => s.data.tasks);
  const [title, setTitle] = useState(task?.title ?? '');
  const [taskDate, setTaskDate] = useState(task?.date ?? date);
  const [time, setTime] = useState(task?.time ?? '');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    const saved = await dispatch({
      type: 'tasks/save',
      task: {
        id: task?.id ?? crypto.randomUUID(),
        title: title.trim(),
        date: taskDate,
        time,
        completed: task?.completed ?? false,
        order:
          task && task.date === taskDate
            ? task.order
            : Math.max(-1, ...tasks.filter((t) => t.date === taskDate).map((t) => t.order)) + 1,
      },
    });
    setBusy(false);
    if (saved) {
      onClose();
      notify(task ? 'Изменения сохранены' : 'Новая задача — первый шаг к результату');
    }
  }
  return (
    <GlassDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <GlassDialogContent>
        <GlassDialogTitle>{task ? 'Редактировать задачу' : 'Новая задача'}</GlassDialogTitle>
        <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <label className="block">
            <FieldLabel>Что запланируем?</FieldLabel>
            <GlassInput
              autoFocus
              required
              maxLength={300}
              className="!w-full"
              clearLabel="Очистить"
              placeholder="Например, закончить важный проект"
              value={title}
              onValueChange={(next: string) => setTitle(next)}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <FieldLabel>Дата</FieldLabel>
              <GlassInput
                type="date"
                required
                min="2000-01-01"
                max="2099-12-31"
                clearable={false}
                className="!w-full"
                value={taskDate}
                onValueChange={(next: string) => setTaskDate(next)}
              />
            </label>
            <label className="block">
              <FieldLabel hint="необязательно">Время</FieldLabel>
              <GlassInput
                type="time"
                clearable={false}
                className="!w-full"
                value={time}
                onValueChange={(next: string) => setTime(next)}
              />
            </label>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>Отмена</GlassDialogClose>
            {task && (
              <GlassDialogClose
                variant="destructive"
                onClick={async () => {
                  if (await dispatch({ type: 'tasks/delete', id: task.id }))
                    notify('Задача удалена');
                }}
              >
                <Trash2 />
                Удалить
              </GlassDialogClose>
            )}
            <GlassDialogClose type="submit" variant="solid" disabled={!title.trim() || busy}>
              {busy ? 'Сохраняем…' : task ? 'Сохранить' : 'Добавить задачу'}
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}

function MoveDialog({
  open,
  date,
  remaining,
  onClose,
  onMoved,
}: {
  open: boolean;
  date: string;
  remaining: number;
  onClose: () => void;
  onMoved: (date: string) => void;
}) {
  const dispatch = useApp((s) => s.dispatch);
  const notify = useApp((s) => s.notify);
  const [moveDate, setMoveDate] = useState(shiftDay(date, 1));
  return (
    <GlassDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <GlassDialogContent>
        <GlassDialogTitle>Новый день — новые возможности</GlassDialogTitle>
        <GlassDialogDescription>
          Перенести невыполненные задачи ({remaining}) на другую дату.
        </GlassDialogDescription>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await dispatch({ type: 'tasks/move', from: date, to: moveDate })) {
              onMoved(moveDate);
              notify('Невыполненные задачи перенесены');
            }
          }}
        >
          <label className="block">
            <FieldLabel>Выберите день</FieldLabel>
            <GlassInput
              type="date"
              required
              min="2000-01-01"
              max="2099-12-31"
              clearable={false}
              className="!w-full"
              value={moveDate}
              onValueChange={(next: string) => setMoveDate(next)}
            />
          </label>
          <GlassDialogFooter>
            <GlassDialogClose>Отмена</GlassDialogClose>
            <GlassDialogClose
              type="submit"
              variant="solid"
              disabled={!moveDate || moveDate === date}
            >
              Перенести задачи
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}

export function Tasks() {
  const allTasks = useApp((s) => s.data.tasks);
  const dispatch = useApp((s) => s.dispatch);
  const [date, setDate] = useState(dateKey());
  const [calendar, setCalendar] = useState(false);
  // The dialogs stay mounted while they close: `open` goes first, their content after.
  const [editor, setEditor] = useState<{ open: boolean; task: Task | null; key: number }>({
    open: false,
    task: null,
    key: 0,
  });
  const [moving, setMoving] = useState({ open: false, key: 0 });
  const [dragged, setDragged] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const tasks = allTasks.filter((task) => task.date === date).sort((a, b) => a.order - b.order);
  const remaining = tasks.filter((task) => !task.completed).length;
  const openEditor = (task: Task | null) =>
    setEditor((e) => ({ open: true, task, key: e.key + 1 }));

  function reorder(source: string, target: string) {
    const ids = tasks.map((task) => task.id);
    const from = ids.indexOf(source),
      to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(from, 1);
    ids.splice(to, 0, source);
    void dispatch({ type: 'tasks/reorder', ids, date });
  }

  const pretty = fromDateKey(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  const short = pretty.replace('.', '');
  const label = dayLabel(date);

  return (
    <Panel aria-label="Ежедневные задачи" className="flex min-h-0 flex-1 flex-col p-5 pb-4">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-baseline gap-2 text-[17px] font-semibold">
            Задачи
            {tasks.length > 0 && (
              <span className="text-[13px] font-normal text-white/50 tabular-nums">
                {tasks.length - remaining} из {tasks.length}
              </span>
            )}
          </h2>
          <IconGlassButton label="Добавить задачу" onClick={() => openEditor(null)}>
            <Plus />
          </IconGlassButton>
        </div>
        <div className="flex items-center gap-2">
          <GlassPopover open={calendar} onOpenChange={setCalendar}>
            <GlassPopoverTrigger
              aria-label="Открыть календарь"
              className="h-10 min-w-0 flex-1 justify-start px-4 text-sm"
            >
              <CalendarDays />
              {label === pretty ? label : `${label}, ${short}`}
            </GlassPopoverTrigger>
            <GlassPopoverContent over="edge" align="start" className="w-[300px]">
              <Calendar
                selected={date}
                onSelect={(value) => {
                  setDate(value);
                  setCalendar(false);
                }}
              />
            </GlassPopoverContent>
          </GlassPopover>
          <GlassButtonGroup material="clear" aria-label="Переключение дней">
            <GlassButtonGroupItem
              aria-label="Предыдущий день"
              className="px-0"
              onClick={() => setDate(shiftDay(date, -1))}
            >
              <ChevronLeft />
            </GlassButtonGroupItem>
            <GlassButtonGroupItem
              aria-label="Следующий день"
              className="px-0"
              onClick={() => setDate(shiftDay(date, 1))}
            >
              <ChevronRight />
            </GlassButtonGroupItem>
          </GlassButtonGroup>
        </div>
      </header>

      <div className="scroll-thin -mx-2 mt-3 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2">
        {tasks.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-6 text-center">
            <div className="mb-1 grid size-12 place-items-center rounded-2xl bg-white/[0.07] text-white/60">
              <ClipboardList className="size-6" strokeWidth={1.4} />
            </div>
            <h3 className="text-[15px] font-semibold">Пространство для ваших планов</h3>
            <p className="text-[13px] text-white/50">Освободите мысли. Запишите главное.</p>
            <GlassButton
              size="sm"
              className="mt-2"
              icon={<Plus />}
              iconPosition="start"
              onClick={() => openEditor(null)}
            >
              Добавить первую задачу
            </GlassButton>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {tasks.map((task, index) => (
              <li
                key={task.id}
                data-task-row
                draggable
                className={`group flex min-h-11 items-center gap-2.5 rounded-2xl px-2 transition-colors hover:bg-white/[0.06] ${dragged === task.id ? 'opacity-40' : ''} ${dragOver === task.id && dragged !== task.id ? 'bg-white/[0.08] ring-1 ring-white/20' : ''}`}
                onDragStart={(event) => {
                  setDragged(task.id);
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', task.id);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(task.id);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  reorder(event.dataTransfer.getData('text/plain'), task.id);
                  setDragged(null);
                  setDragOver(null);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setDragOver(null);
                }}
              >
                <GripVertical
                  aria-hidden
                  className="size-3.5 shrink-0 cursor-grab text-white/25 group-hover:text-white/50"
                />
                <NamedCheckbox
                  name={`${task.completed ? 'Вернуть в работу' : 'Отметить выполненной'}: ${task.title}`}
                  shape="circle"
                  color="#34c759"
                  checked={task.completed}
                  onChange={() => void dispatch({ type: 'tasks/toggle', id: task.id })}
                />
                <button
                  type="button"
                  title="Редактировать задачу"
                  className={`min-w-0 flex-1 cursor-pointer truncate py-2 text-left text-[14px] outline-none focus-visible:underline ${task.completed ? 'text-white/40 line-through' : 'text-white/90'}`}
                  onClick={() => openEditor(task)}
                >
                  {task.title}
                </button>
                {task.time && (
                  <span className="shrink-0 text-[12px] text-white/45 tabular-nums">
                    {task.time}
                  </span>
                )}
                <GlassDropdownMenu>
                  <GlassDropdownMenuTrigger
                    aria-label={`Действия: ${task.title}`}
                    className="!h-8 !w-8 shrink-0 !px-0"
                  >
                    <Ellipsis />
                  </GlassDropdownMenuTrigger>
                  <GlassDropdownMenuContent align="end">
                    <GlassDropdownMenuItem onClick={() => openEditor(task)}>
                      <Pencil />
                      Изменить / перенести
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuItem
                      disabled={index === 0}
                      onClick={() => reorder(task.id, tasks[index - 1].id)}
                    >
                      <ArrowUp />
                      Переместить выше
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuItem
                      disabled={index === tasks.length - 1}
                      onClick={() => reorder(task.id, tasks[index + 1].id)}
                    >
                      <ArrowDown />
                      Переместить ниже
                    </GlassDropdownMenuItem>
                    <GlassDropdownMenuSeparator />
                    <GlassDropdownMenuItem
                      destructive
                      onClick={() => void dispatch({ type: 'tasks/delete', id: task.id })}
                    >
                      <Trash2 />
                      Удалить
                    </GlassDropdownMenuItem>
                  </GlassDropdownMenuContent>
                </GlassDropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </div>

      {tasks.length > 0 && (
        <footer className="mt-2 flex items-center justify-between border-t border-white/[0.07] pt-3 text-[12px] text-white/50">
          <span className="tabular-nums">{remaining > 0 ? `Осталось: ${remaining}` : ''}</span>
          {remaining > 0 ? (
            <GlassButton
              size="sm"
              icon={<ArrowRight />}
              onClick={() => setMoving((m) => ({ open: true, key: m.key + 1 }))}
            >
              Перенести невыполненные
            </GlassButton>
          ) : (
            <span className="flex items-center gap-1.5 text-[#5ee38a]">
              <Check className="size-3.5" />
              На сегодня всё. Вы молодец!
            </span>
          )}
        </footer>
      )}

      <TaskDialog
        key={`editor-${editor.key}`}
        open={editor.open}
        task={editor.task}
        date={date}
        onClose={() => setEditor((e) => ({ ...e, open: false }))}
      />
      <MoveDialog
        key={`move-${moving.key}-${date}`}
        open={moving.open}
        date={date}
        remaining={remaining}
        onClose={() => setMoving((m) => ({ ...m, open: false }))}
        onMoved={(next) => {
          setMoving((m) => ({ ...m, open: false }));
          setDate(next);
        }}
      />
    </Panel>
  );
}
