import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Task } from '../../shared/types';
import { dateKey, dayLabel, fromDateKey, shiftDay } from '../../shared/time';
import { useApp } from '../state/store';
import { Calendar } from './Calendar';
import { IconButton, Modal } from './Shared';
import styles from './Tasks.module.css';

function TaskEditor({
  task,
  date,
  onClose,
}: {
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
    <Modal title={task ? 'Редактировать задачу' : 'Новая задача'} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="task-form">
        <label>
          Что запланируем?
          <input
            autoFocus
            placeholder="Например, закончить важный проект"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={300}
          />
        </label>
        <div className="form-columns">
          <label>
            Дата
            <input
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              required
              value={taskDate}
              onChange={(e) => setTaskDate(e.target.value)}
            />
          </label>
          <label>
            Время <span className="muted">необязательно</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <div className="modal-actions">
          {task && (
            <button
              type="button"
              className="text-button danger"
              onClick={async () => {
                if (await dispatch({ type: 'tasks/delete', id: task.id })) {
                  onClose();
                  notify('Задача удалена');
                }
              }}
            >
              <Trash2 size={16} />
              Удалить
            </button>
          )}
          <button type="button" className="text-button" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="accent-button" disabled={!title.trim() || busy}>
            {busy ? 'Сохраняем…' : task ? 'Сохранить' : 'Добавить задачу'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function Tasks() {
  const allTasks = useApp((s) => s.data.tasks);
  const dispatch = useApp((s) => s.dispatch);
  const notify = useApp((s) => s.notify);
  const [date, setDate] = useState(dateKey());
  const [calendar, setCalendar] = useState(false);
  const [editor, setEditor] = useState<Task | 'new' | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0 });
  const [dragged, setDragged] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [moveDate, setMoveDate] = useState(shiftDay(date, 1));
  const calendarRef = useRef<HTMLDivElement>(null);
  const tasks = allTasks.filter((task) => task.date === date).sort((a, b) => a.order - b.order);
  const remaining = tasks.filter((task) => !task.completed).length;
  const closeEditor = useCallback(() => setEditor(null), []);
  const closeMoving = useCallback(() => setMoving(false), []);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (
        !calendarRef.current?.contains(e.target as Node) &&
        !(e.target as Element).closest('[aria-label="Открыть календарь"]')
      )
        setCalendar(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCalendar(false);
        setMenu(null);
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[data-task-menu]')) setMenu(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu]);
  function reorder(source: string, target: string) {
    const ids = tasks.map((task) => task.id);
    const from = ids.indexOf(source),
      to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(from, 1);
    ids.splice(to, 0, source);
    void dispatch({ type: 'tasks/reorder', ids, date });
  }
  return (
    <section className={styles.card} aria-label="Ежедневные задачи">
      <header className={styles.header}>
        <div className={styles.heading}>
          <IconButton label="Открыть календарь" onClick={() => setCalendar(!calendar)}>
            <CalendarDays size={26} strokeWidth={1.6} />
          </IconButton>
          <h2>Задачи</h2>
        </div>
        <div className={styles.dateArea} ref={calendarRef}>
          <div className={styles.dateControl}>
            <IconButton label="Предыдущий день" onClick={() => setDate(shiftDay(date, -1))}>
              <ChevronLeft size={20} />
            </IconButton>
            <button
              className={styles.dateLabel}
              aria-expanded={calendar}
              onClick={() => setCalendar(!calendar)}
            >
              {dayLabel(date)}
              <ChevronDown size={16} />
            </button>
            <IconButton label="Следующий день" onClick={() => setDate(shiftDay(date, 1))}>
              <ChevronRight size={20} />
            </IconButton>
          </div>
          {calendar && (
            <Calendar
              selected={date}
              onSelect={(value) => {
                setDate(value);
                setCalendar(false);
              }}
            />
          )}
        </div>
        <IconButton
          label="Добавить задачу"
          className={styles.addButton}
          onClick={() => setEditor('new')}
        >
          <Plus size={27} strokeWidth={1.4} />
        </IconButton>
      </header>
      <div className={styles.list}>
        {tasks.length === 0 ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <ClipboardList size={29} strokeWidth={1.2} />
            </div>
            <h3>Пространство для ваших планов</h3>
            <p>Освободите мысли. Запишите главное.</p>
            <button className={styles.emptyAdd} onClick={() => setEditor('new')}>
              <Plus size={14} />
              Добавить первую задачу
            </button>
          </div>
        ) : (
          tasks.map((task, index) => (
            <div
              key={task.id}
              className={`${styles.row} ${task.completed ? styles.completed : ''} ${dragged === task.id ? styles.dragging : ''} ${dragOver === task.id && dragged !== task.id ? styles.dragOver : ''}`}
              draggable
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
              <GripVertical className={styles.grip} size={13} aria-hidden="true" />
              <button
                className={styles.checkbox}
                aria-label={`${task.completed ? 'Вернуть в работу' : 'Отметить выполненной'}: ${task.title}`}
                role="checkbox"
                aria-checked={task.completed}
                onClick={() => void dispatch({ type: 'tasks/toggle', id: task.id })}
              >
                {task.completed && <Check size={17} strokeWidth={2.8} />}
              </button>
              <button
                className={styles.taskTitle}
                title="Редактировать задачу"
                onClick={() => setEditor(task)}
              >
                {task.title}
              </button>
              {task.time && <span className={styles.taskTime}>{task.time}</span>}
              <div className={styles.menuArea} data-task-menu>
                <IconButton
                  label={`Действия: ${task.title}`}
                  className={styles.more}
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setMenuPosition({
                      left: Math.min(window.innerWidth - 214, rect.right - 202),
                      top: Math.min(window.innerHeight - 170, rect.bottom + 5),
                    });
                    setMenu(menu === task.id ? null : task.id);
                  }}
                >
                  <MoreHorizontal size={18} />
                </IconButton>
                {menu === task.id &&
                  createPortal(
                    <div data-task-menu className={styles.taskMenu} style={menuPosition}>
                      <button
                        onClick={() => {
                          setEditor(task);
                          setMenu(null);
                        }}
                      >
                        <Pencil size={14} />
                        Изменить / перенести
                      </button>
                      <button
                        disabled={index === 0}
                        onClick={() => {
                          reorder(task.id, tasks[index - 1].id);
                          setMenu(null);
                        }}
                      >
                        <ArrowUp size={14} />
                        Переместить выше
                      </button>
                      <button
                        disabled={index === tasks.length - 1}
                        onClick={() => {
                          reorder(task.id, tasks[index + 1].id);
                          setMenu(null);
                        }}
                      >
                        <ArrowDown size={14} />
                        Переместить ниже
                      </button>
                      <button
                        className="danger"
                        onClick={async () => {
                          await dispatch({ type: 'tasks/delete', id: task.id });
                          setMenu(null);
                        }}
                      >
                        <Trash2 size={14} />
                        Удалить
                      </button>
                    </div>,
                    document.body,
                  )}
              </div>
            </div>
          ))
        )}
      </div>
      {tasks.length > 0 && (
        <footer className={styles.footer}>
          <span>
            {fromDateKey(date).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              weekday: 'short',
            })}
          </span>
          {remaining > 0 ? (
            <button
              onClick={() => {
                setMoveDate(shiftDay(date, 1));
                setMoving(true);
              }}
            >
              Перенести невыполненные
              <ArrowRight size={12} />
            </button>
          ) : (
            <span className={styles.allDone}>
              <Check size={12} />
              На сегодня всё. Вы молодец!
            </span>
          )}
        </footer>
      )}
      {editor && (
        <TaskEditor task={editor === 'new' ? null : editor} date={date} onClose={closeEditor} />
      )}
      {moving && (
        <Modal title="Новый день — новые возможности" onClose={closeMoving}>
          <form
            className="task-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await dispatch({ type: 'tasks/move', from: date, to: moveDate })) {
                setMoving(false);
                setDate(moveDate);
                notify('Невыполненные задачи перенесены');
              }
            }}
          >
            <p className="muted">Перенести невыполненные задачи ({remaining}) на другую дату.</p>
            <label>
              Выберите день
              <input
                type="date"
                min="2000-01-01"
                max="2099-12-31"
                value={moveDate}
                onChange={(event) => setMoveDate(event.target.value)}
                required
              />
            </label>
            <div className="modal-actions">
              <button type="button" className="text-button" onClick={closeMoving}>
                Отмена
              </button>
              <button className="accent-button" disabled={!moveDate || moveDate === date}>
                Перенести задачи
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
