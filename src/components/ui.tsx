import { Component, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Board, ColumnCategory, MemberInfo } from '../types';
import { useLayer } from '../lib/layers';
import { isTouch, useNarrow } from '../lib/screen';
import { cls, hashColor } from '../lib/utils';
import { Icon } from './Icons';
import { t } from '../i18n';

// ---------------------------------------------------------------------------
// Error boundary
// ---------------------------------------------------------------------------

interface BoundaryProps {
  children: ReactNode;
  /** When this value changes, a caught error is cleared and the children are rendered again. */
  resetKey?: unknown;
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

/** Keeps a rendering error in one part of the UI from unmounting the whole app. */
export class ErrorBoundary extends Component<BoundaryProps, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  componentDidUpdate(prev: BoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return this.props.fallback ? this.props.fallback(error, this.reset) : <ErrorPanel error={error} onRetry={this.reset} />;
  }
}

export function ErrorPanel({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="error-panel" role="alert">
      <h3>{t('Something went wrong')}</h3>
      <p className="muted small">{error.message}</p>
      <div className="form-actions">
        {onRetry && (
          <button className="btn btn-subtle" onClick={onRetry}>
            {t('Try again')}
          </button>
        )}
        <button className="btn btn-primary" onClick={() => location.reload()}>
          {t('Reload the page')}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Avatar
// ---------------------------------------------------------------------------

/** Avatars are loaded only from GitHub, so a forged profile cannot point them at a tracking server. */
const AVATAR_URL = /^https:\/\/avatars\.githubusercontent\.com\//;

export function Avatar({ info, size = 24, title }: { info?: Partial<MemberInfo> | null; size?: number; title?: string }) {
  const [broken, setBroken] = useState(false);
  const label = title ?? (info ? `${info.name || info.login}${info.login && info.name !== info.login ? ` (@${info.login})` : ''}` : t('Unassigned'));
  if (!info) {
    return (
      <span className="avatar avatar-empty" style={{ width: size, height: size }} title={label}>
        <Icon name="user" size={size * 0.62} />
      </span>
    );
  }
  if (info.avatarUrl && AVATAR_URL.test(info.avatarUrl) && !broken) {
    return (
      <img
        className="avatar"
        src={info.avatarUrl}
        width={size}
        height={size}
        alt=""
        title={label}
        onError={() => setBroken(true)}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    );
  }
  const letter = (info.name || info.login || '?').trim()[0]?.toUpperCase() ?? '?';
  return (
    <span className="avatar avatar-letter" style={{ width: size, height: size, background: hashColor(info.login || info.name || ''), fontSize: size * 0.45 }} title={label}>
      {letter}
    </span>
  );
}

/** Name and avatar of a person on the board; the entry is removed with the member, so others show as former members. */
export function memberOf(board: Board, id: string | null | undefined): MemberInfo | null {
  if (!id) return null;
  return board.memberInfo[id] ?? (board.members[id] ? { login: id, name: id, avatarUrl: '' } : { login: '', name: t('Former member'), avatarUrl: '' });
}

// ---------------------------------------------------------------------------
// Lozenges
// ---------------------------------------------------------------------------

export function StatusLozenge({ category, children }: { category: ColumnCategory; children: ReactNode }) {
  return <span className={`lozenge lozenge-${category}`}>{children}</span>;
}

export function LabelChip({ text, onRemove }: { text: string; onRemove?: () => void }) {
  return (
    <span className="chip" style={{ ['--chip' as string]: hashColor(text) }}>
      {text}
      {onRemove && (
        <button className="chip-x" onClick={onRemove} aria-label={t('Remove {name}', { name: text })}>
          <Icon name="close" size={10} />
        </button>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

/**
 * The handle of a sheet that slides up from the bottom on phones (dialogs, menus): pull it down or
 * tap it to close. Hidden on wide screens.
 */
export function SheetGrip({ onClose }: { onClose: () => void }) {
  const from = useRef<number | null>(null);
  // The click that follows a pull is part of it, not a tap.
  const pulled = useRef(false);
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const sheet = e.currentTarget.parentElement!;
    const y = from.current === null ? 0 : Math.max(0, e.clientY - from.current);
    sheet.style.translate = y ? `0 ${y}px` : '';
    if (y > 5) pulled.current = true;
    return y;
  };
  return (
    <button
      type="button"
      className="sheet-grip"
      aria-label={t('Close')}
      tabIndex={-1}
      onPointerDown={(e) => {
        from.current = e.clientY;
        pulled.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => from.current !== null && move(e)}
      onPointerUp={(e) => {
        const y = move(e);
        from.current = null;
        e.currentTarget.parentElement!.style.translate = '';
        if (y > 60) onClose();
      }}
      onPointerCancel={(e) => {
        from.current = null;
        move(e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!pulled.current) onClose();
      }}
    />
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  size = 'md',
  className,
  headerExtra,
}: {
  title?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  headerExtra?: ReactNode;
}) {
  const downOnBackdrop = useRef(false);
  useLayer(onClose);
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => (downOnBackdrop.current = e.target === e.currentTarget)}
      onMouseUp={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose();
        downOnBackdrop.current = false;
      }}
    >
      <div className={cls('modal', `modal-${size}`, className)} role="dialog" aria-modal="true">
        {size === 'sm' && <SheetGrip onClose={onClose} />}
        {(title || headerExtra) && (
          <div className="modal-head">
            {typeof title === 'string' ? <h2>{title}</h2> : title}
            <div className="modal-head-actions">
              {headerExtra}
              <button className="icon-btn" onClick={onClose} aria-label={t('Close')}>
                <Icon name="close" size={18} />
              </button>
            </div>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Popover (positioned relative to an anchor, rendered into body; on phones a sheet at the bottom)
// ---------------------------------------------------------------------------

export function Popover({
  anchor,
  onClose,
  children,
  width,
  align = 'start',
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  align?: 'start' | 'end';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null);
  const sheet = useNarrow();
  useLayer(onClose);

  useLayoutEffect(() => {
    if (!anchor || sheet) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const el = ref.current;
      const w = el?.offsetWidth ?? width ?? 240;
      const h = el?.offsetHeight ?? 200;
      const spaceBelow = window.innerHeight - r.bottom - 8;
      const spaceAbove = r.top - 8;
      let top = r.bottom + 4;
      let maxH = Math.max(160, spaceBelow);
      if (h > spaceBelow && spaceAbove > spaceBelow) {
        maxH = Math.max(160, spaceAbove);
        top = Math.max(8, r.top - 4 - Math.min(h, maxH));
      }
      let left = align === 'end' ? r.right - w : r.left;
      left = Math.min(Math.max(8, left), window.innerWidth - w - 8);
      setPos({ top, left, maxH });
    };
    place();
    const ro = new ResizeObserver(place);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, width, align, sheet]);

  useEffect(() => {
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      // The sheet has a backdrop to tap; closing already on press would let the tap through to the page.
      if (sheet || ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key, true);
    };
  }, [anchor, onClose, sheet]);

  if (sheet) {
    return createPortal(
      // Clicks must not reach the card or row the menu belongs to (React passes them on through portals).
      <div className="sheet-backdrop" onClick={(e) => (e.stopPropagation(), e.target === e.currentTarget && onClose())}>
        <div ref={ref} className="popover">
          <SheetGrip onClose={onClose} />
          {children}
        </div>
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div
      ref={ref}
      className="popover"
      // Off-screen until placed, not hidden: a hidden search box could not take the focus.
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width, maxHeight: pos?.maxH }}
    >
      {children}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Select menu (single and multi select, search, create)
// ---------------------------------------------------------------------------

export interface Option {
  value: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

interface SelectProps {
  options: Option[];
  value: string | null | string[];
  onChange: (v: string | null | string[]) => void;
  multi?: boolean;
  placeholder?: string;
  searchable?: boolean;
  allowCreate?: boolean;
  createLabel?: (q: string) => string;
  clearable?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  renderValue?: (selected: Option[]) => ReactNode;
  className?: string;
  width?: number;
  triggerClass?: string;
  ariaLabel?: string;
}

export function Select({
  options,
  value,
  onChange,
  multi,
  placeholder = t('Select…'),
  searchable,
  allowCreate,
  createLabel = (q) => t('Create "{name}"', { name: q }),
  clearable,
  clearLabel = t('None'),
  disabled,
  renderValue,
  className,
  width,
  triggerClass,
  ariaLabel,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const selectedValues = useMemo(() => (Array.isArray(value) ? value : value ? [value] : []), [value]);
  const selected = selectedValues.map((v) => options.find((o) => o.value === v) ?? { value: v, label: v });
  const showSearch = searchable ?? (options.length > 7 || allowCreate);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s) || o.hint?.toLowerCase().includes(s)) : options;
  }, [options, q]);
  const canCreate = allowCreate && q.trim() && !options.some((o) => o.label.toLowerCase() === q.trim().toLowerCase());
  const items: (Option & { create?: boolean; clear?: boolean })[] = [
    // Not while searching: Enter would clear the value instead of picking the match.
    ...(clearable && !multi && !q.trim() ? [{ value: '__clear', label: clearLabel, clear: true }] : []),
    ...filtered,
    ...(canCreate ? [{ value: q.trim(), label: createLabel(q.trim()), create: true }] : []),
  ];

  const show = () => {
    // Start on the current value, so that Enter keeps it.
    setActive(Math.max(0, items.findIndex((o) => selectedValues.includes(o.value))));
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setQ('');
    btn.current?.focus({ preventScroll: true });
  };

  const pick = (o: Option & { clear?: boolean }) => {
    if (o.clear) {
      close();
      onChange(null);
      return;
    }
    if (multi) {
      const set = new Set(selectedValues);
      if (set.has(o.value)) set.delete(o.value);
      else set.add(o.value);
      onChange([...set]);
      setQ('');
    } else {
      close();
      onChange(o.value);
    }
  };

  return (
    <div className={cls('select', className)}>
      <button
        ref={btn}
        type="button"
        className={cls('select-trigger', triggerClass, open && 'is-open')}
        onClick={() => (open ? close() : show())}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
      >
        {renderValue ? (
          renderValue(selected)
        ) : selected.length ? (
          <span className="select-value">
            {selected.map((o) => (
              <span key={o.value} className="select-value-item">
                {o.icon}
                <span>{o.label}</span>
              </span>
            ))}
          </span>
        ) : (
          <span className="select-placeholder">{placeholder}</span>
        )}
        {!disabled && <Icon name="chevronDown" size={14} className="select-caret" />}
      </button>
      {open && (
        <Popover anchor={btn.current} onClose={close} width={width ?? Math.max(220, btn.current?.offsetWidth ?? 0)}>
          {showSearch && (
            <div className="popover-search">
              <input
                // Not on touch screens, where the keyboard would cover the list.
                autoFocus={!isTouch()}
                value={q}
                placeholder={allowCreate ? t('Find or create…') : t('Search…')}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActive((a) => Math.min(items.length - 1, a + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActive((a) => Math.max(0, a - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (items[active]) pick(items[active]);
                  }
                }}
              />
            </div>
          )}
          <div className="menu" role="listbox" aria-multiselectable={multi}>
            {items.length === 0 && !allowCreate && <div className="menu-empty">{t('Nothing found')}</div>}
            {items.map((o, i) => {
              const isSel = !o.create && !o.clear && selectedValues.includes(o.value);
              return (
                <button
                  key={(o.create ? 'create:' : '') + o.value}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  className={cls('menu-item', isSel && 'is-selected', i === active && showSearch && !isTouch() && 'is-active', o.clear && 'menu-item-muted')}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                >
                  {multi && !o.create && <span className={cls('checkbox', isSel && 'is-checked')}>{isSel && <Icon name="check" size={11} />}</span>}
                  {o.create && <Icon name="plus" size={14} />}
                  {o.icon}
                  <span className="menu-label">{o.label}</span>
                  {o.hint && <span className="menu-hint">{o.hint}</span>}
                  {!multi && isSel && <Icon name="check" size={14} className="menu-check" />}
                </button>
              );
            })}
          </div>
          {allowCreate && !q.trim() && <div className="menu-empty small">{t('To add your own, type its name above')}</div>}
          {/* Picking one of several does not close the list; on phones there is no page around it to tap. */}
          {multi && (
            <div className="sheet-done">
              <button type="button" className="btn btn-primary" onClick={close}>
                {t('OK')}
              </button>
            </div>
          )}
        </Popover>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Action menu
// ---------------------------------------------------------------------------

export interface MenuAction {
  label: string;
  icon?: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  /** A heading above this action and the ones after it that name the same section. */
  section?: string;
}

export function ActionMenu({ actions, label = t('Actions'), icon = 'more', align = 'end', buttonClass = 'icon-btn' }: { actions: MenuAction[]; label?: string; icon?: string; align?: 'start' | 'end'; buttonClass?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const visible = actions.filter((a) => !a.hidden);
  if (!visible.length) return null;
  return (
    <>
      <button
        ref={btn}
        className={buttonClass}
        onClick={(e) => (e.stopPropagation(), setOpen((o) => !o))}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon name={icon} size={18} />
      </button>
      {open && (
        <Popover anchor={btn.current} onClose={() => setOpen(false)} width={220} align={align}>
          <div className="menu">
            {visible.map((a, i) => (
              <Fragment key={i}>
                {a.section !== visible[i - 1]?.section && (a.section ? <div className="menu-section">{a.section}</div> : <hr />)}
                <button
                  className={cls('menu-item', a.danger && 'menu-item-danger')}
                  disabled={a.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    // The item is about to unmount: hand focus back to the button first, so a confirmation
                    // the action opens returns focus there instead of to the top of the page.
                    btn.current?.focus({ preventScroll: true });
                    a.onClick();
                  }}
                >
                  {a.icon && <Icon name={a.icon} size={16} />}
                  <span className="menu-label">{a.label}</span>
                </button>
              </Fragment>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Inline text editing
// ---------------------------------------------------------------------------

export function InlineText({
  value,
  onSave,
  disabled,
  className,
  placeholder,
  multiline,
  maxLength,
  onClose,
}: {
  value: string;
  onSave: (v: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  /** For a text shown by the parent: the editor is open from the start, and this is called when it closes. */
  onClose?: () => void;
}) {
  const [edit, setEdit] = useState(!!onClose);
  const [v, setV] = useState(value);
  useEffect(() => {
    if (!edit) setV(value);
  }, [value, edit]);
  if (!edit || disabled) {
    return (
      <div
        className={cls('inline-text', !disabled && 'is-editable', className, !value && 'is-empty')}
        onClick={() => !disabled && setEdit(true)}
        tabIndex={disabled ? undefined : 0}
        onKeyDown={(e) => !disabled && e.key === 'Enter' && setEdit(true)}
        role={disabled ? undefined : 'button'}
      >
        {value || placeholder}
      </div>
    );
  }
  const close = () => {
    setEdit(false);
    onClose?.();
  };
  const commit = () => {
    close();
    const t = v.trim();
    if (t && t !== value) onSave(t);
  };
  const props = {
    autoFocus: true,
    value: v,
    maxLength,
    className: cls('inline-input', className),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV(e.target.value),
    // The caret starts at the end of the text; browsers put it at the start of a textarea.
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.target.setSelectionRange(e.target.value.length, e.target.value.length),
    onBlur: commit,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.shiftKey && multiline)) {
        e.preventDefault();
        commit();
      }
      if (e.key === 'Escape') {
        e.stopPropagation();
        setV(value);
        close();
      }
    },
  };
  return multiline ? <textarea rows={2} {...props} /> : <input {...props} />;
}

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      {label && <div className="muted">{label}</div>}
    </div>
  );
}

export function EmptyState({ icon = 'board', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon name={icon} size={36} />
      </div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="filter-search">
      <Icon name="search" size={16} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} />
      {value && (
        <button className="icon-btn" onClick={() => onChange('')} aria-label={t('Clear search')}>
          <Icon name="close" size={12} />
        </button>
      )}
    </label>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** A small dialog that asks for a name. `children`: more fields below it. */
export function NameDialog({ title, name, setName, error, onSave, onClose, children }: { title: string; name: string; setName: (v: string) => void; error?: string; onSave: (name: string) => void; onClose: () => void; children?: ReactNode }) {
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

export const MAX_NAME = 60;

export function ProgressBar({ done, progress, total }: { done: number; progress: number; total: number }) {
  if (!total) return <div className="progress"><div className="progress-empty" /></div>;
  const pd = (done / total) * 100;
  const pp = (progress / total) * 100;
  return (
    <div className="progress" title={t('Done: {done}, in progress: {progress}, to do: {todo}', { done, progress, todo: total - done - progress })}>
      <div className="progress-done" style={{ width: `${pd}%` }} />
      <div className="progress-progress" style={{ width: `${pp}%` }} />
    </div>
  );
}
