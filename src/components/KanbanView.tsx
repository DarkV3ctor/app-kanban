import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import type { Column, Issue, Priority } from '../types';
import { useApp } from '../app-context';
import { applyFilters, epicOf, isEpic, newIssueDraft } from '../lib/issues';
import { PRIORITIES, cls, rankBetween, readPref, writePref } from '../lib/utils';
import { fieldName, nobodyLabel, priorityLabel } from '../lib/fields';
import { isTouch, useNarrow } from '../lib/screen';
import { hapticTap } from '../telegram';
import { t } from '../i18n';
import { newColumnId } from '../templates';
import { useBoard } from './board-context';
import { FilterBar } from './FilterBar';
import { IssueCard } from './IssueCard';
import { Icon, PriorityIcon, TypeIcon } from './Icons';
import { ActionMenu, Avatar, NameDialog, Select, memberOf } from './ui';

type GroupBy = 'none' | 'assignee' | 'epic' | 'priority';

interface Lane {
  key: string;
  title: string;
  icon?: React.ReactNode;
  issues: Issue[];
}

/** A row of the phone layout: a card, or the name of a column or (without a column) of a group. */
interface Row {
  key: string;
  lane: Lane;
  column?: Column;
  issue?: Issue;
}

// Memoized: re-renders only when the board context changes, not on every BoardPage render.
export const KanbanView = memo(function KanbanView() {
  const { user, store, run } = useApp();
  const { board, issues, byId, perms, filters, openIssue, newIssue, updateIssue, updateBoard, canDelete, deleteIssue } = useBoard();
  const [groupBy, setGroupBy] = useState<GroupBy>(() => readPref('kb-group-' + board.id, 'none'));
  const [showEpics, setShowEpics] = useState(() => readPref('kb-epics-' + board.id, 'show') === 'show');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const narrow = useNarrow();
  /** Phones: the closed columns ("lane::column"), remembered per board. */
  const [closedColumns, setClosedColumns] = useState(() => new Set(readPref('kb-closed-' + board.id, '').split(',').filter(Boolean)));
  const toggleColumn = (key: string) => {
    const next = toggled(closedColumns, key);
    setClosedColumns(next);
    writePref('kb-closed-' + board.id, [...next].join(','));
  };
  /** Phones: the column ("lane::column") an issue is being added to. */
  const [adding, setAdding] = useState<string | null>(null);
  /** The issue whose title is being edited on its card. */
  const [renaming, setRenaming] = useState<string | null>(null);

  const visible = useMemo(() => {
    let list = applyFilters(board, issues, filters, user);
    if (!showEpics || groupBy === 'epic') list = list.filter((i) => !isEpic(board, i));
    return list;
  }, [board, issues, filters, user, showEpics, groupBy]);

  const lanes: Lane[] = useMemo(() => {
    if (groupBy === 'none') return [{ key: 'all', title: '', issues: visible }];
    const map = new Map<string, Issue[]>();
    const push = (k: string, i: Issue) => {
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(i);
    };
    for (const i of visible) {
      if (groupBy === 'assignee') push(i.assigneeId ?? 'none', i);
      // Only epics have lanes: an issue whose epic was changed to another type goes to "No epic".
      else if (groupBy === 'epic') push(epicOf(board, byId, i)?.id ?? 'none', i);
      else push(i.priority, i);
    }
    const res: Lane[] = [];
    if (groupBy === 'priority') {
      for (const p of PRIORITIES) {
        const name = priorityLabel(board, p.id);
        res.push({ key: p.id, title: name, icon: <PriorityIcon priority={p.id} name={name} />, issues: map.get(p.id) ?? [] });
      }
      return res.filter((l) => l.issues.length > 0);
    }
    if (groupBy === 'assignee') {
      const ids = [...map.keys()].filter((k) => k !== 'none');
      ids.sort((a, b) => (a === user.ghId ? -1 : b === user.ghId ? 1 : (board.memberInfo[a]?.login ?? a).localeCompare(board.memberInfo[b]?.login ?? b)));
      for (const id of ids) res.push({ key: id, title: memberOf(board, id)!.name, icon: <Avatar info={memberOf(board, id)} size={20} />, issues: map.get(id)! });
      res.push({ key: 'none', title: nobodyLabel(board), icon: <Avatar info={null} size={20} title={nobodyLabel(board)} />, issues: map.get('none') ?? [] });
      return res;
    }
    const epics = issues.filter((i) => isEpic(board, i)).sort((a, b) => a.rank - b.rank);
    for (const e of epics) {
      if (!map.has(e.id)) continue;
      res.push({ key: e.id, title: `${board.key}-${e.number} · ${e.title}`, icon: <TypeIcon type={board.issueTypes.find((t) => t.id === e.type)} />, issues: map.get(e.id)! });
    }
    res.push({ key: 'none', title: t('No epic'), issues: map.get('none') ?? [] });
    return res;
  }, [groupBy, visible, byId, board, issues, user.ghId]);

  const inColumn = (lane: Lane | undefined, columnId: string) => (lane?.issues ?? []).filter((i) => i.status === columnId).sort((a, b) => a.rank - b.rank);

  /**
   * Phones: the columns one below another, so the board only scrolls up and down. For drag and drop
   * it is a single list, in which the names of the columns (and groups) are rows between the cards;
   * a separate list per column would make short and closed columns hard to hit.
   */
  const rows: Row[] = !narrow
    ? []
    : lanes.flatMap((lane) => [
        ...(groupBy === 'none' ? [] : [{ key: `lane::${lane.key}`, lane }]),
        ...(collapsed.has(lane.key) ? [] : board.columns).flatMap((column) => {
          const key = `${lane.key}::${column.id}`;
          const cards = inColumn(lane, column.id);
          // With grouping, most columns of a group are empty: they would only be in the way.
          if (groupBy !== 'none' && !cards.length) return [];
          return [{ key, lane, column }, ...(closedColumns.has(key) ? [] : cards.map((issue) => ({ key: issue.id, lane, column, issue })))];
        }),
      ]);
  const list = useRef<HTMLDivElement>(null);

  /** Puts a card at a position (counted without the card itself) of a column; colId null keeps its status. */
  const moveCard = (issue: Issue, laneKey: string, colId: string | null, index: number) => {
    const status = colId ?? issue.status;
    const lane = lanes.find((l) => l.key === laneKey);
    const dest = inColumn(lane, status);
    if (dest[index]?.id === issue.id) return;
    const others = dest.filter((i) => i.id !== issue.id);
    const before = others[index - 1];
    const after = others[index];
    let rank = rankBetween(before?.rank, after?.rank);
    // Halving the gap over and over runs out of floating-point precision. Then the whole column
    // (all lanes, filtered-out cards included) is renumbered around the dropped card.
    if ((before && !(rank > before.rank)) || (after && !(rank < after.rank))) {
      const column = issues.filter((i) => i.status === status && i.id !== issue.id).sort((a, b) => a.rank - b.rank);
      const at = before ? column.findIndex((i) => i.id === before.id) + 1 : after ? Math.max(0, column.findIndex((i) => i.id === after.id)) : column.length;
      column.splice(at, 0, issue);
      rank = (at + 1) * 1000;
      const renumber = column.flatMap((x, k) => (x.id !== issue.id && x.rank !== (k + 1) * 1000 ? [{ id: x.id, patch: { rank: (k + 1) * 1000 }, changes: [] }] : []));
      run(store.updateIssues(board.id, user, renumber));
    }
    const patch: Partial<Issue> = { rank };
    if (status !== issue.status) patch.status = status;
    if (!lane?.issues.some((i) => i.id === issue.id)) {
      if (groupBy === 'assignee') patch.assigneeId = laneKey === 'none' ? null : laneKey;
      if (groupBy === 'epic') patch.epicId = laneKey === 'none' ? null : laneKey;
      if (groupBy === 'priority') patch.priority = laneKey as Priority;
    }
    updateIssue(issue, patch);
  };

  const onDragEnd = ({ source, destination, draggableId }: DropResult) => {
    list.current?.classList.remove('is-dragging-card');
    const issue = byId.get(draggableId);
    if (!destination || !issue || !perms.edit) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;
    if (!narrow) {
      const [laneKey, colId] = destination.droppableId.split('::');
      return moveCard(issue, laneKey, colId, destination.index);
    }
    // One list of names and cards: the card belongs to the nearest name above it.
    const above = rows.filter((r) => r.issue?.id !== issue.id).slice(0, destination.index);
    const at = above.findLastIndex((r) => !r.issue);
    const head = above[at] ?? rows[0];
    moveCard(issue, head.lane.key, head.column?.id ?? null, Math.max(0, above.length - at - 1));
  };

  const [newColumn, setNewColumn] = useState<string | null>(null);
  const addColumn = (name: string) => {
    setNewColumn(null);
    updateBoard({ columns: [...board.columns, { id: newColumnId(), name, category: 'progress', wip: 0 }] });
  };

  const quickCreate = async (status: string, title: string, laneKey: string, onTop = false) => {
    const col = board.columns.find((c) => c.id === status);
    const extra: Partial<Issue> = {};
    if (groupBy === 'assignee' && laneKey !== 'none') extra.assigneeId = laneKey;
    if (groupBy === 'epic' && laneKey !== 'none') extra.epicId = laneKey;
    if (groupBy === 'priority') extra.priority = laneKey as Priority;
    const ranks = issues.filter((i) => i.status === status).map((i) => i.rank);
    const draft = newIssueDraft(board, user, {
      title,
      status,
      rank: !ranks.length ? 1000 : onTop ? Math.min(...ranks) - 1000 : Math.max(...ranks) + 1000,
      resolvedAt: col?.category === 'done' ? Date.now() : null,
      ...extra,
    });
    const created = await run(store.createIssue(board.id, user, draft));
    return !!created;
  };

  const countByCol = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of issues) if (!isEpic(board, i) || showEpics) m.set(i.status, (m.get(i.status) ?? 0) + 1);
    return m;
  }, [issues, board, showEpics]);

  const isOver = (c: Column) => c.wip > 0 && (countByCol.get(c.id) ?? 0) > c.wip;

  const laneHead = (lane: Lane) =>
    groupBy !== 'none' && (
      <button className="lane-head" onClick={() => setCollapsed((s) => toggled(s, lane.key))} aria-expanded={!collapsed.has(lane.key)}>
        <Icon name={collapsed.has(lane.key) ? 'chevronRight' : 'chevronDown'} size={14} />
        {lane.icon}
        <span className="lane-title">{lane.title}</span>
        <span className="muted small">{lane.issues.length}</span>
      </button>
    );

  const card = (i: Issue, idx: number, columnId: string) => (
    <Draggable key={i.id} draggableId={i.id} index={idx} isDragDisabled={!perms.edit}>
      {(dp, ds) => (
        <div
          ref={dp.innerRef}
          {...dp.draggableProps}
          {...dp.dragHandleProps}
          className="card-wrap"
          style={dp.draggableProps.style}
          // Quick delete: Delete (or Backspace) on a focused card asks, then deletes it.
          onKeyDown={(e) => {
            if ((e.key === 'Delete' || e.key === 'Backspace') && !ds.isDragging && canDelete(i)) {
              e.preventDefault();
              deleteIssue(i);
            }
          }}
        >
          <IssueCard
            board={board}
            issue={i}
            epic={epicOf(board, byId, i)}
            onOpen={openIssue}
            dragging={ds.isDragging}
            renaming={renaming === i.id}
            setRenaming={perms.edit ? setRenaming : undefined}
            updateIssue={updateIssue}
          />
          {!ds.isDragging && renaming !== i.id && (
            <ActionMenu
              buttonClass="card-menu"
              label={t('Actions for {key}', { key: `${board.key}-${i.number}` })}
              actions={[
                { label: t('Rename'), icon: 'edit', onClick: () => setRenaming(i.id), hidden: !perms.edit },
                ...board.columns
                  .filter((x) => perms.edit && x.id !== columnId)
                  .map((x) => ({ label: x.name, icon: 'chevronRight', section: t('Move to'), onClick: () => updateIssue(i, { status: x.id }) })),
                { label: t('Delete'), icon: 'trash', onClick: () => deleteIssue(i), danger: true, hidden: !canDelete(i) },
              ]}
            />
          )}
        </div>
      )}
    </Draggable>
  );

  /** Phones: the name of a column. It stays on screen while its cards scroll by; a tap closes the column. */
  const columnHead = (c: Column, lane: Lane, key: string) => {
    const closed = closedColumns.has(key);
    return (
      <>
        <div className={cls('column-head', `cat-${c.category}`, isOver(c) && 'is-over')}>
          <button className="stack-toggle" onClick={() => toggleColumn(key)} aria-expanded={!closed}>
            <Icon name={closed ? 'chevronRight' : 'chevronDown'} size={16} />
            <span className="column-name">{c.name}</span>
            <span className="column-count">
              {groupBy === 'none' ? (countByCol.get(c.id) ?? 0) : inColumn(lane, c.id).length}
              {groupBy === 'none' && c.wip > 0 && ` / ${c.wip}`}
            </span>
            {c.category === 'done' && <Icon name="check" size={14} className="column-done-icon" />}
          </button>
          {perms.edit && (
            <button
              className="stack-add"
              // Keeps the focus in the open form, so that this tap closes it once, not twice.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setAdding(adding === key ? null : key)}
              aria-label={`${t('Create issue')}: ${c.name}`}
              aria-expanded={adding === key}
            >
              <Icon name="plus" size={20} />
            </button>
          )}
        </div>
        {adding === key && <QuickCreateForm onCreate={(title) => quickCreate(c.id, title, lane.key, true)} onClose={() => setAdding(null)} />}
      </>
    );
  };

  const stack = () => (
    <div className="kanban-stack" ref={list}>
      <Droppable droppableId="stack" isDropDisabled={!perms.edit}>
        {(p) => (
          <div ref={p.innerRef} {...p.droppableProps}>
            {rows.map((r, idx) =>
              r.issue ? (
                card(r.issue, idx, r.issue.status)
              ) : (
                <Draggable key={r.key} draggableId={r.key} index={idx} isDragDisabled>
                  {(dp) => (
                    <div ref={dp.innerRef} {...dp.draggableProps} style={dp.draggableProps.style} className={cls(r.column ? 'stack-column' : 'stack-lane', adding === r.key && 'is-adding')} data-column={r.column?.id}>
                      {r.column ? columnHead(r.column, r.lane, r.key) : laneHead(r.lane)}
                    </div>
                  )}
                </Draggable>
              ),
            )}
            {p.placeholder}
          </div>
        )}
      </Droppable>
      {perms.admin && (
        <button className="stack-add-column" onClick={() => setNewColumn('')}>
          <Icon name="plus" size={16} /> {t('Add column')}
        </button>
      )}
    </div>
  );

  return (
    <div className="kanban-view">
      <div className="view-head">
        <h1>{board.name}</h1>
        <div className="view-actions view-create">
          {perms.edit && (
            <button className="btn btn-primary" onClick={() => newIssue()}>
              <Icon name="plus" size={16} /> {t('Create issue')}
            </button>
          )}
        </div>
      </div>
      <FilterBar
        extra={
          <>
            <label className="inline-label">{t('Group by')}</label>
            <Select
              value={groupBy}
              onChange={(v) => {
                const g = (v as GroupBy) ?? 'none';
                setGroupBy(g);
                writePref('kb-group-' + board.id, g);
              }}
              options={[
                { value: 'none', label: t('None') },
                { value: 'assignee', label: fieldName(board, 'assigneeId') },
                { value: 'epic', label: fieldName(board, 'epicId') },
                { value: 'priority', label: fieldName(board, 'priority') },
              ]}
              triggerClass="filter-btn"
              width={180}
            />
            <button
              className={cls('filter-btn', !showEpics && 'is-active')}
              onClick={() => {
                setShowEpics(!showEpics);
                writePref('kb-epics-' + board.id, showEpics ? 'hide' : 'show');
              }}
              title={t('Hide epics from the board — they stay available in filters and grouping')}
            >
              {showEpics ? t('Hide epics') : t('Epics hidden')}
            </button>
          </>
        }
      />
      <DragDropContext
        // Names that stay on screen go back to their places in the list before it is measured.
        onBeforeCapture={() => list.current?.classList.add('is-dragging-card')}
        onDragStart={hapticTap}
        onDragEnd={onDragEnd}
      >
        {narrow ? (
          stack()
        ) : (
          <div className="kanban-scroll">
            <div className="kanban" style={{ ['--cols' as string]: board.columns.length }}>
              <div className="kanban-header-row">
                {board.columns.map((c) => {
                  const count = countByCol.get(c.id) ?? 0;
                  return (
                    <div key={c.id} className={cls('column-head', `cat-${c.category}`, isOver(c) && 'is-over')}>
                      <span className="column-name">{c.name}</span>
                      <span className="column-count">
                        {count}
                        {c.wip > 0 && ` / ${c.wip}`}
                      </span>
                      {c.category === 'done' && <Icon name="check" size={14} className="column-done-icon" />}
                    </div>
                  );
                })}
                {perms.admin && (
                  <button className="column-add" onClick={() => setNewColumn('')} title={t('Add column')} aria-label={t('Add column')}>
                    <Icon name="plus" size={16} />
                  </button>
                )}
              </div>
              {lanes.map((lane) => {
                const isCollapsed = collapsed.has(lane.key);
                return (
                  <div key={lane.key} className="lane">
                    {laneHead(lane)}
                    {!isCollapsed && (
                      <div className="lane-row">
                        {board.columns.map((c, ci) => {
                          const list = inColumn(lane, c.id);
                          return (
                            <Droppable key={c.id} droppableId={`${lane.key}::${c.id}`} isDropDisabled={!perms.edit}>
                              {(p, s) => (
                                <div ref={p.innerRef} {...p.droppableProps} className={cls('column', s.isDraggingOver && 'is-over')}>
                                  {list.map((i, idx) => card(i, idx, c.id))}
                                  {p.placeholder}
                                  {perms.edit && (ci === 0 || list.length > 0 || groupBy === 'none') && (
                                    <QuickCreate onCreate={(title) => quickCreate(c.id, title, lane.key)} />
                                  )}
                                </div>
                              )}
                            </Droppable>
                          );
                        })}
                        {perms.admin && <div className="column-add-spacer" />}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </DragDropContext>
      {newColumn !== null && <NameDialog title={t('Add column')} name={newColumn} setName={setNewColumn} onSave={addColumn} onClose={() => setNewColumn(null)} />}
    </div>
  );
});

/** The set with the value added or, if it was there, removed. */
function toggled(set: Set<string>, value: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

function QuickCreate({ onCreate }: { onCreate: (title: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  if (open) return <QuickCreateForm onCreate={onCreate} onClose={() => setOpen(false)} />;
  return (
    <button className="quick-create-btn" onClick={() => setOpen(true)}>
      <Icon name="plus" size={14} /> {t('Create issue')}
    </button>
  );
}

function QuickCreateForm({ onCreate, onClose }: { onCreate: (title: string) => Promise<boolean>; onClose: () => void }) {
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  // The box grows with the title (up to max-height in CSS), so no line is cut off above the buttons.
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [v]);
  const submit = async () => {
    const title = v.trim();
    if (!title) return onClose();
    if (busy) return;
    setBusy(true);
    const ok = await onCreate(title);
    setBusy(false);
    if (ok) setV('');
  };
  return (
    <div className="quick-create">
      <textarea
        ref={ta}
        autoFocus
        rows={2}
        value={v}
        maxLength={500}
        // Not "disabled": that would take the focus away and close a phone's keyboard before the next title.
        readOnly={busy}
        placeholder={isTouch() ? t('What needs to be done?') : t('What needs to be done? (Enter — create, Esc — cancel)')}
        enterKeyHint="done"
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === 'Escape') onClose();
        }}
        onBlur={() => !v.trim() && onClose()}
      />
      <div className="quick-create-actions">
        <button className="btn btn-primary btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={submit} disabled={busy}>
          {t('Create')}
        </button>
        <button className="btn btn-subtle btn-sm" onClick={onClose}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  );
}
