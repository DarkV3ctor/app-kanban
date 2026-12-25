import { useState, type ReactNode } from 'react';
import { useApp } from '../app-context';
import { EMPTY_FILTERS, applyFilters, filtersActive, isEpic, type Filters } from '../lib/issues';
import { useNarrow } from '../lib/screen';
import { PRIORITIES, cls } from '../lib/utils';
import { fieldName, hasField, nobodyLabel, priorityLabel } from '../lib/fields';
import { isTodo } from '../lib/todo';
import { t } from '../i18n';
import { useBoard } from './board-context';
import { Icon, PriorityIcon, TypeIcon } from './Icons';
import { Avatar, Modal, SearchBox, Select, memberOf } from './ui';

interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

/** A filter that takes any of several values. */
interface FilterGroup {
  key: 'types' | 'priorities' | 'labels' | 'components' | 'versions' | 'epics';
  label: string;
  options: FilterOption[];
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string[]; options: FilterOption[]; onChange: (v: string[]) => void }) {
  return (
    <Select
      multi
      options={options}
      value={value}
      onChange={(v) => onChange((v as string[]) ?? [])}
      triggerClass={cls('filter-btn', value.length > 0 && 'is-active')}
      renderValue={(sel) => (
        <span>
          {label}
          {sel.length > 0 && <span className="filter-count">{sel.length}</span>}
        </span>
      )}
      width={240}
    />
  );
}

/** Search and filters of a board. On phones everything but the search is behind a button, in a sheet. */
export function FilterBar({ extra, showHideDone }: { extra?: ReactNode; showHideDone?: boolean }) {
  const { user } = useApp();
  const { board, issues, filters, setFilters } = useBoard();
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters({ ...filters, [k]: v });

  const members = board.memberIds.filter((id) => board.members[id]);
  const assigneeIds = [...new Set([...members, ...issues.map((i) => i.assigneeId).filter((x): x is string => !!x)])];
  const epics = issues.filter((i) => isEpic(board, i));

  const toggle = (k: FilterGroup['key'] | 'assignees', value: string) => {
    const list: string[] = filters[k];
    setFilters({ ...filters, [k]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] });
  };

  const groups: FilterGroup[] = [];
  if (hasField(board, 'type')) groups.push({ key: 'types', label: fieldName(board, 'type'), options: board.issueTypes.map((t) => ({ value: t.id, label: t.name, icon: <TypeIcon type={t} /> })) });
  groups.push({
    key: 'priorities',
    label: fieldName(board, 'priority'),
    options: PRIORITIES.map((p) => {
      const name = priorityLabel(board, p.id);
      return { value: p.id, label: name, icon: <PriorityIcon priority={p.id} name={name} /> };
    }),
  });
  if (board.labels.length > 0) groups.push({ key: 'labels', label: fieldName(board, 'labels'), options: board.labels.map((l) => ({ value: l, label: l })) });
  if (hasField(board, 'components') && board.components.length > 0) groups.push({ key: 'components', label: fieldName(board, 'components'), options: board.components.map((l) => ({ value: l, label: l })) });
  if (board.versions.length > 0) {
    groups.push({
      key: 'versions',
      label: fieldName(board, 'fixVersionId'),
      options: [...board.versions.filter((v) => v.status !== 'archived').map((v) => ({ value: v.id, label: v.name, icon: <Icon name={isTodo(board) ? 'list' : 'release'} size={14} /> })), { value: 'none', label: isTodo(board) ? t('Tasks') : t('No version') }],
    });
  }
  if (epics.length > 0) {
    groups.push({
      key: 'epics',
      label: fieldName(board, 'epicId'),
      options: [...epics.map((e) => ({ value: e.id, label: `${board.key}-${e.number} ${e.title}`, icon: <TypeIcon type={board.issueTypes.find((t) => t.id === e.type)} /> })), { value: 'none', label: t('No epic') }],
    });
  }

  const search = <SearchBox value={filters.text} onChange={(v) => set('text', v)} label={t('Search issues')} />;
  const toggles = (
    <>
      <button className={cls('filter-btn', filters.onlyMine && 'is-active')} onClick={() => set('onlyMine', !filters.onlyMine)} title={t('Assigned to @{login}', { login: user.login })}>
        {t('My issues')}
      </button>
      <button className={cls('filter-btn', filters.recent && 'is-active')} onClick={() => set('recent', !filters.recent)}>
        {t('Updated this week')}
      </button>
      {showHideDone && (
        <button className={cls('filter-btn', filters.hideDone && 'is-active')} onClick={() => set('hideDone', !filters.hideDone)}>
          {t('Hide done')}
        </button>
      )}
    </>
  );

  if (narrow) {
    const used = groups.filter((g) => filters[g.key].length > 0).length + [filters.assignees.length > 0, filters.onlyMine, filters.recent, showHideDone && filters.hideDone].filter(Boolean).length;
    const chip = (k: FilterGroup['key'] | 'assignees', o: FilterOption) => {
      const on = (filters[k] as string[]).includes(o.value);
      return (
        <button key={o.value} className={cls('filter-btn', on && 'is-active')} aria-pressed={on} onClick={() => toggle(k, o.value)}>
          {o.icon}
          <span className="menu-label">{o.label}</span>
        </button>
      );
    };
    return (
      <div className="filter-bar">
        {search}
        <button className={cls('filter-btn', 'filter-open', used > 0 && 'is-active')} onClick={() => setOpen(true)} aria-label={t('Filters')} title={t('Filters')} aria-haspopup="dialog">
          <Icon name="filter" size={18} />
          {used > 0 && <span className="filter-count">{used}</span>}
        </button>
        {open && (
          <Modal
            title={t('Filters')}
            onClose={() => setOpen(false)}
            size="sm"
            className="filter-sheet"
            footer={
              <>
                <button className="btn btn-subtle" disabled={!filtersActive(filters)} onClick={() => setFilters(EMPTY_FILTERS)}>
                  {t('Clear filters')}
                </button>
                <button className="btn btn-primary" onClick={() => setOpen(false)}>
                  {t('Show ({n})', { n: applyFilters(board, issues, filters, user).length })}
                </button>
              </>
            }
          >
            <div className="filter-chips">{toggles}</div>
            <div className="field-label">{fieldName(board, 'assigneeId')}</div>
            <div className="filter-chips">
              {[...assigneeIds, 'none'].map((id) => {
                const who = id === 'none' ? null : memberOf(board, id);
                return chip('assignees', { value: id, label: who ? who.name : nobodyLabel(board), icon: <Avatar info={who} size={20} /> });
              })}
            </div>
            {groups.map((g) => (
              <div key={g.key}>
                <div className="field-label">{g.label}</div>
                <div className="filter-chips">{g.options.map((o) => chip(g.key, o))}</div>
              </div>
            ))}
            {extra && <div className="filter-extra">{extra}</div>}
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div className="filter-bar">
      {search}
      <div className="filter-avatars">
        {assigneeIds.slice(0, 8).map((id) => (
          <button key={id} className={cls('filter-avatar', filters.assignees.includes(id) && 'is-active')} onClick={() => toggle('assignees', id)} title={memberOf(board, id)!.name}>
            <Avatar info={memberOf(board, id)} size={30} />
          </button>
        ))}
        <button className={cls('filter-avatar', filters.assignees.includes('none') && 'is-active')} onClick={() => toggle('assignees', 'none')} title={nobodyLabel(board)}>
          <Avatar info={null} size={30} title={nobodyLabel(board)} />
        </button>
      </div>
      {groups.map((g) => (
        <FilterSelect key={g.key} label={g.label} value={filters[g.key]} options={g.options} onChange={(v) => setFilters({ ...filters, [g.key]: v })} />
      ))}
      {toggles}
      {filtersActive(filters) && (
        <button className="btn btn-link" onClick={() => setFilters(EMPTY_FILTERS)}>
          {t('Clear filters')}
        </button>
      )}
      {extra && <div className="filter-extra">{extra}</div>}
    </div>
  );
}
