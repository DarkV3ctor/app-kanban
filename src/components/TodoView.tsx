import { memo, useState, type ReactNode } from 'react';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import type { Issue, Version } from '../types';
import { useApp } from '../app-context';
import { navigate, useRoute } from '../router';
import { locale, t, tk } from '../i18n';
import { newIssueDraft } from '../lib/issues';
import { inList, isImportant, listDefaults } from '../lib/todo';
import { addDays, cls, columnCategory, dueState, formatDate, isDone, rankBetween, readPref, todayISO, uid, writePref } from '../lib/utils';
import { useBoard } from './board-context';
import { Icon } from './Icons';
import { ActionMenu, Avatar, Field, LabelChip, Modal, SearchBox, Select, memberOf } from './ui';

/*
 * The screen of a to-do board: the lists in the board menu (TodoNav) and the tasks of the open one
 * (TodoView). How lists, folders and tasks are stored: see lib/todo.ts.
 */

const SMART_LISTS = [
  { id: 'myday', name: tk('My Day'), icon: 'sun' },
  { id: 'important', name: tk('Important'), icon: 'star' },
  { id: 'planned', name: tk('Planned'), icon: 'calendar' },
  { id: 'assigned', name: tk('Assigned to me'), icon: 'user' },
  { id: 'tasks', name: tk('Tasks'), icon: 'home' },
];

const fmtToday = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });

/** The open list: My Day at first; Tasks when the list in the link is gone (its tasks moved there). */
function useCurrentList(): string {
  const { board } = useBoard();
  const id = useRoute().query.get('list') ?? 'myday';
  return SMART_LISTS.some((s) => s.id === id) || board.versions.some((v) => v.id === id) ? id : 'tasks';
}

function dueText(iso: string, today: string): string {
  return iso === today ? t('Today') : iso === addDays(today, 1) ? t('Tomorrow') : formatDate(iso);
}

// ---------------------------------------------------------------------------
// The tasks of a list
// ---------------------------------------------------------------------------

// Memoized: re-renders only when the board context or the open list changes, not on every BoardPage render.
export const TodoView = memo(function TodoView() {
  const { store, user, run } = useApp();
  const { board, issues, byId, perms, updateIssue } = useBoard();
  const list = useCurrentList();
  const today = todayISO();
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const smart = SMART_LISTS.find((s) => s.id === list);

  // The search looks through all the lists.
  const text = query.trim().toLowerCase();
  const tasks = issues.filter((i) =>
    text ? [i.title, i.description, ...i.labels, ...i.checklist.map((c) => c.text)].some((s) => s.toLowerCase().includes(text)) : inList(board, i, list, user.ghId, today),
  );
  const byDate = !text && list === 'planned';
  const open = tasks.filter((i) => !isDone(board, i)).sort((a, b) => (byDate && (a.dueDate ?? '').localeCompare(b.dueDate ?? '')) || a.rank - b.rank);
  const done = tasks.filter((i) => isDone(board, i)).sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0));
  // Tasks have their own order in Tasks and in the board's lists; the other lists only collect them.
  const canDrag = perms.edit && !text && (!smart || list === 'tasks');

  const add = async () => {
    const value = title.trim();
    if (!value) return;
    setTitle('');
    const rank = issues.length ? Math.min(...issues.map((i) => i.rank)) - 1000 : 1000;
    const created = await run(store.createIssue(board.id, user, newIssueDraft(board, user, { ...listDefaults(list, user.ghId, today), title: value, rank })));
    // Not saved: the text comes back, unless the next one is being typed already.
    if (!created) setTitle((next) => next || value);
  };

  const onDragEnd = ({ destination, draggableId }: DropResult) => {
    const issue = byId.get(draggableId);
    if (!destination || !issue || open[destination.index]?.id === draggableId) return;
    const rest = open.filter((i) => i.id !== draggableId);
    // shortcut: no renumbering, so dozens of moves into the same gap run out of precision; renumber as KanbanView does if that happens
    updateIssue(issue, { rank: rankBetween(rest[destination.index - 1]?.rank, rest[destination.index]?.rank) });
  };

  const row = (i: Issue) => <TodoRow issue={i} list={text ? '' : list} today={today} />;

  return (
    <div className="todo-view">
      <div className="view-head">
        <div>
          <h1>{text ? t('Search results') : smart ? t(smart.name) : board.versions.find((v) => v.id === list)?.name}</h1>
          {!text && list === 'myday' && <p className="muted">{fmtToday.format(new Date())}</p>}
        </div>
        <SearchBox value={query} onChange={setQuery} label={t('Search tasks')} />
      </div>
      {perms.edit && !text && (
        <form
          className="todo-add"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Icon name="plus" size={18} />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Add a task')} aria-label={t('Add a task')} maxLength={500} enterKeyHint="done" />
          {title.trim() && (
            <button className="btn btn-primary btn-sm" type="submit">
              {t('Add')}
            </button>
          )}
        </form>
      )}
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="tasks" isDropDisabled={!canDrag}>
          {(p) => (
            <div ref={p.innerRef} {...p.droppableProps}>
              {open.map((i, idx) => (
                <Draggable key={i.id} draggableId={i.id} index={idx} isDragDisabled={!canDrag}>
                  {(dp, ds) => (
                    <div ref={dp.innerRef} {...dp.draggableProps} {...dp.dragHandleProps} className={cls('todo-item', ds.isDragging && 'is-dragging')} style={dp.draggableProps.style}>
                      {row(i)}
                    </div>
                  )}
                </Draggable>
              ))}
              {p.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      {tasks.length === 0 && (
        <p className="todo-empty muted">
          {text ? t('Nothing found') : list === 'myday' ? t('Plan your day: add tasks here, or put them into My Day from other lists. Tomorrow it starts empty again.') : t('No tasks here yet')}
        </p>
      )}
      {done.length > 0 && (
        <details className="todo-done" open={!!text || undefined}>
          <summary>
            {t('Completed')} <span className="muted">{done.length}</span>
          </summary>
          {done.map((i) => (
            <div key={i.id} className="todo-item">
              {row(i)}
            </div>
          ))}
        </details>
      )}
    </div>
  );
});

function TodoRow({ issue, list, today }: { issue: Issue; list: string; today: string }) {
  const { board, perms, openIssue, updateIssue, canDelete, deleteIssue } = useBoard();
  const done = isDone(board, issue);
  const important = isImportant(issue);
  const inMyDay = issue.myDay === today;
  const due = dueState(issue.dueDate, done);
  const own = board.versions.find((v) => v.id === issue.fixVersionId);
  const steps = issue.checklist.filter((c) => c.done).length;
  const assignee = memberOf(board, issue.assigneeId);
  const tomorrow = addDays(today, 1);

  const toggleDone = () => {
    const status = board.columns.find((c) => (c.category === 'done') !== done)?.id;
    if (status) updateIssue(issue, { status });
  };

  return (
    <div
      className={cls('todo-row', done && 'is-done')}
      onClick={() => openIssue(issue)}
      onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && openIssue(issue)}
      role="button"
      tabIndex={0}
      aria-label={issue.title}
    >
      <input type="checkbox" className="todo-check" checked={done} disabled={!perms.edit} onClick={(e) => e.stopPropagation()} onChange={toggleDone} aria-label={t('Completed: {title}', { title: issue.title })} />
      <div className="todo-text">
        <div className="todo-title">{issue.title}</div>
        <div className="todo-meta">
          {inMyDay && list !== 'myday' && (
            <span className="card-badge">
              <Icon name="sun" size={12} /> {t('My Day')}
            </span>
          )}
          {own && own.id !== list && (
            <span className="card-badge">
              <Icon name="list" size={12} /> {own.name}
            </span>
          )}
          {issue.checklist.length > 0 && (
            <span className={cls('card-badge', steps === issue.checklist.length && 'is-complete')} title={t('Checklist')}>
              <Icon name="checklist" size={13} /> {steps}/{issue.checklist.length}
            </span>
          )}
          {issue.dueDate && (
            <span className={cls('card-badge', due && `due-${due}`)} title={t('Due: {date}', { date: formatDate(issue.dueDate) })}>
              <Icon name="calendar" size={12} /> {dueText(issue.dueDate, today)}
            </span>
          )}
          {issue.labels.map((l) => (
            <LabelChip key={l} text={l} />
          ))}
        </div>
      </div>
      {assignee && board.memberIds.length > 1 && <Avatar info={assignee} size={24} />}
      <button
        className={cls('icon-btn', 'todo-star', important && 'is-on')}
        onClick={(e) => {
          e.stopPropagation();
          updateIssue(issue, { priority: important ? 'medium' : 'high' });
        }}
        disabled={!perms.edit}
        aria-pressed={important}
        aria-label={t('Important')}
        title={t('Important')}
      >
        <Icon name="star" size={18} />
      </button>
      <ActionMenu
        label={t('Actions for {key}', { key: issue.title })}
        actions={[
          { label: inMyDay ? t('Remove from My Day') : t('Add to My Day'), icon: 'sun', onClick: () => updateIssue(issue, { myDay: inMyDay ? null : today }), hidden: !perms.edit },
          { label: t('Due today'), icon: 'calendar', onClick: () => updateIssue(issue, { dueDate: today }), hidden: !perms.edit || issue.dueDate === today },
          { label: t('Due tomorrow'), icon: 'calendar', onClick: () => updateIssue(issue, { dueDate: tomorrow }), hidden: !perms.edit || issue.dueDate === tomorrow },
          { label: t('Remove due date'), icon: 'close', onClick: () => updateIssue(issue, { dueDate: null }), hidden: !perms.edit || !issue.dueDate },
          { label: t('Delete'), icon: 'trash', onClick: () => deleteIssue(issue), danger: true, hidden: !canDelete(issue) },
        ]}
      />
    </div>
  );
}

/** My Day and the star of a task, in its dialog. */
export function TodoToggles({ issue }: { issue: Issue }) {
  const { perms, updateIssue } = useBoard();
  const today = todayISO();
  const inMyDay = issue.myDay === today;
  const important = isImportant(issue);
  return (
    <div className="todo-toggles">
      <button className={cls('filter-btn', inMyDay && 'is-active')} aria-pressed={inMyDay} disabled={!perms.edit} onClick={() => updateIssue(issue, { myDay: inMyDay ? null : today })}>
        <Icon name="sun" size={16} /> {t('My Day')}
      </button>
      <button className={cls('filter-btn', important && 'is-active')} aria-pressed={important} disabled={!perms.edit} onClick={() => updateIssue(issue, { priority: important ? 'medium' : 'high' })}>
        <Icon name="star" size={16} /> {t('Important')}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The lists and folders in the board menu
// ---------------------------------------------------------------------------

/** The same array with two of its items in each other's place. */
const swap = <T,>(all: T[], a: T, b: T) => all.map((x) => (x === a ? b : x === b ? a : x));

/** `active` is false while another view of the board (calendar, settings…) is open. */
export function TodoNav({ active, onNavigate }: { active: boolean; onNavigate: () => void }) {
  const { store, user, run, confirm } = useApp();
  const { board, issues, perms, updateBoard } = useBoard();
  const current = useCurrentList();
  const today = todayISO();
  const closedKey = 'kb-folders-closed-' + board.id;
  const [closed, setClosed] = useState<string[]>(() => readPref(closedKey, '').split('\n'));
  /** The list being added or edited, or the folder being added ('') or renamed. */
  const [editing, setEditing] = useState<{ list: Version } | { folder: string } | null>(null);

  const lists = board.versions;
  const folders = board.components;
  const folderOf = (v: Version) => (folders.includes(v.folder) ? v.folder : '');

  const toggle = (folder: string) => {
    const next = closed.includes(folder) ? closed.filter((x) => x !== folder) : [...closed, folder];
    setClosed(next);
    writePref(closedKey, next.join('\n'));
  };

  const saveList = (v: Version) => {
    setEditing(null);
    const exists = lists.some((x) => x.id === v.id);
    updateBoard({
      versions: exists ? lists.map((x) => (x.id === v.id ? v : x)) : [...lists, v],
      ...(v.folder && !folders.includes(v.folder) ? { components: [...folders, v.folder] } : {}),
    });
    if (!exists) {
      navigate(`/b/${board.id}?list=${v.id}`);
      onNavigate();
    }
  };
  const removeList = async (v: Version) => {
    const tasks = issues.filter((i) => i.fixVersionId === v.id);
    const ok = await confirm({
      title: t('Delete list "{name}"?', { name: v.name }),
      text: tasks.length ? t('Its tasks ({n}) will not be deleted: they move to "Tasks".', { n: tasks.length }) : undefined,
      confirmText: t('Delete'),
      danger: true,
    });
    if (!ok) return;
    await run(async () => {
      await store.updateIssues(
        board.id,
        user,
        tasks.map((i) => ({ id: i.id, patch: { fixVersionId: null }, changes: [{ field: 'fixVersionId', from: v.name, to: '' }] })),
      );
      await store.updateBoard(board.id, { versions: lists.filter((x) => x.id !== v.id) });
    });
  };

  const saveFolder = (old: string, name: string) => {
    setEditing(null);
    if (!old) updateBoard({ components: [...folders, name] });
    else updateBoard({ components: folders.map((x) => (x === old ? name : x)), versions: lists.map((v) => (v.folder === old ? { ...v, folder: name } : v)) });
  };
  const removeFolder = async (name: string) => {
    const inside = lists.some((v) => v.folder === name);
    if (inside && !(await confirm({ title: t('Delete folder "{name}"?', { name }), text: t('Its lists and tasks stay: the lists will just have no folder.'), confirmText: t('Delete'), danger: true }))) return;
    updateBoard({ components: folders.filter((x) => x !== name), versions: lists.map((v) => (v.folder === name ? { ...v, folder: '' } : v)) });
  };

  const newList = (folder: string): Version => ({ id: 'l-' + uid(6), name: '', description: '', status: 'unreleased', startDate: null, releaseDate: null, folder });

  const link = (id: string, name: string, icon: string, menu?: ReactNode) => {
    const left = issues.filter((i) => inList(board, i, id, user.ghId, today) && columnCategory(board, i.status) !== 'done').length;
    return (
      <div key={id} className="todo-nav-item">
        <a href={`#/b/${board.id}?list=${id}`} className={cls('sidebar-link', active && current === id && 'is-active')} onClick={onNavigate} title={name}>
          <Icon name={icon} size={18} />
          <span className="todo-nav-name">{name}</span>
          {left > 0 && <span className="todo-count">{left}</span>}
        </a>
        {menu}
      </div>
    );
  };

  const listsIn = (folder: string) => {
    const group = lists.filter((v) => folderOf(v) === folder);
    return group.map((v, i) =>
      link(
        v.id,
        v.name,
        'list',
        perms.admin && (
          <ActionMenu
            buttonClass="icon-btn todo-nav-menu"
            label={t('Actions for {key}', { key: v.name })}
            actions={[
              { label: t('Rename or move to a folder'), icon: 'edit', onClick: () => setEditing({ list: v }) },
              { label: t('Move up'), icon: 'arrowUp', onClick: () => updateBoard({ versions: swap(lists, v, group[i - 1]) }), hidden: i === 0 },
              { label: t('Move down'), icon: 'arrowDown', onClick: () => updateBoard({ versions: swap(lists, v, group[i + 1]) }), hidden: i === group.length - 1 },
              { label: t('Delete list'), icon: 'trash', onClick: () => removeList(v), danger: true },
            ]}
          />
        ),
      ),
    );
  };

  return (
    <div className="todo-nav">
      {SMART_LISTS.filter((s) => s.id !== 'assigned' || board.memberIds.length > 1).map((s) => link(s.id, t(s.name), s.icon))}
      <hr />
      {listsIn('')}
      {folders.map((name, i) => (
        <div key={name}>
          <div className="todo-nav-item">
            <button className="sidebar-link todo-folder" aria-expanded={!closed.includes(name)} onClick={() => toggle(name)} title={name}>
              <Icon name="folder" size={18} />
              <span className="todo-nav-name">{name}</span>
              <Icon name={closed.includes(name) ? 'chevronRight' : 'chevronDown'} size={14} />
            </button>
            {perms.admin && (
              <ActionMenu
                buttonClass="icon-btn todo-nav-menu"
                label={t('Actions for {key}', { key: name })}
                actions={[
                  { label: t('New list in this folder'), icon: 'plus', onClick: () => setEditing({ list: newList(name) }) },
                  { label: t('Rename'), icon: 'edit', onClick: () => setEditing({ folder: name }) },
                  { label: t('Move up'), icon: 'arrowUp', onClick: () => updateBoard({ components: swap(folders, name, folders[i - 1]) }), hidden: i === 0 },
                  { label: t('Move down'), icon: 'arrowDown', onClick: () => updateBoard({ components: swap(folders, name, folders[i + 1]) }), hidden: i === folders.length - 1 },
                  { label: t('Delete folder'), icon: 'trash', onClick: () => removeFolder(name), danger: true },
                ]}
              />
            )}
          </div>
          {!closed.includes(name) && <div className="todo-folder-lists">{listsIn(name)}</div>}
        </div>
      ))}
      {perms.admin && (
        <div className="todo-nav-new">
          <button className="btn btn-subtle btn-sm" onClick={() => setEditing({ list: newList('') })}>
            <Icon name="plus" size={14} /> {t('New list')}
          </button>
          <button className="btn btn-subtle btn-sm" onClick={() => setEditing({ folder: '' })}>
            <Icon name="folder" size={14} /> {t('New folder')}
          </button>
        </div>
      )}
      <hr />
      {editing && ('list' in editing ? <ListDialog list={editing.list} folders={folders} onSave={saveList} onClose={() => setEditing(null)} /> : <FolderDialog name={editing.folder} folders={folders} onSave={(name) => saveFolder(editing.folder, name)} onClose={() => setEditing(null)} />)}
    </div>
  );
}

function ListDialog({ list, folders, onSave, onClose }: { list: Version; folders: string[]; onSave: (v: Version) => void; onClose: () => void }) {
  const [name, setName] = useState(list.name);
  const [folder, setFolder] = useState(folders.includes(list.folder) ? list.folder : '');
  return (
    <NameDialog title={list.name ? t('List "{name}"', { name: list.name }) : t('New list')} name={name} setName={setName} onSave={(n) => onSave({ ...list, name: n, folder })} onClose={onClose}>
      <Field label={t('Folder')}>
        <Select options={folders.map((x) => ({ value: x, label: x }))} value={folder} onChange={(v) => setFolder(((v as string | null) ?? '').slice(0, MAX_NAME))} placeholder={t('No folder')} clearLabel={t('No folder')} clearable allowCreate />
      </Field>
    </NameDialog>
  );
}

function FolderDialog({ name: old, folders, onSave, onClose }: { name: string; folders: string[]; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(old);
  const taken = name.trim() !== old && folders.includes(name.trim());
  return <NameDialog title={old ? t('Folder "{name}"', { name: old }) : t('New folder')} name={name} setName={setName} error={taken ? t('There is a folder with this name already') : undefined} onSave={onSave} onClose={onClose} />;
}

const MAX_NAME = 60;

function NameDialog({ title, name, setName, error, onSave, onClose, children }: { title: string; name: string; setName: (v: string) => void; error?: string; onSave: (name: string) => void; onClose: () => void; children?: ReactNode }) {
  const ok = !!name.trim() && !error;
  return (
    <Modal
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button className="btn btn-subtle" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn btn-primary" disabled={!ok} onClick={() => onSave(name.trim())}>
            {t('Save')}
          </button>
        </>
      }
    >
      <Field label={t('Name')} hint={error}>
        <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok && onSave(name.trim())} maxLength={MAX_NAME} />
      </Field>
      {children}
    </Modal>
  );
}
