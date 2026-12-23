import type { Board, Issue, IssueDraft } from '../types';

/*
 * To-do boards (the "todo" template). They are ordinary boards underneath: a task is an issue, its list
 * is the fix version (board.versions, each with a folder), the folder names are board.components, the
 * steps are the checklist and the star is a high priority. So members, history, export and import work
 * for them as they are. Pure functions (no UI, no i18n), so they can be unit-tested in Node.
 */

export const isTodo = (board: Pick<Board, 'template'>): boolean => board.template === 'todo';

export const isImportant = (i: Pick<Issue, 'priority'>): boolean => i.priority === 'high' || i.priority === 'highest';

/**
 * Whether a task is in a list: one of the smart lists, or the board's own list with this id.
 * "tasks" holds the tasks that are in none of the board's own lists; "My Day" empties itself every day.
 */
export function inList(board: Pick<Board, 'versions'>, i: Issue, list: string, me: string, today: string): boolean {
  switch (list) {
    case 'myday':
      return i.myDay === today;
    case 'important':
      return isImportant(i);
    case 'planned':
      return i.dueDate !== null;
    case 'assigned':
      return i.assigneeId === me;
    case 'tasks':
      return !board.versions.some((v) => v.id === i.fixVersionId);
    default:
      return i.fixVersionId === list;
  }
}

/** What a task added in a list starts with, so that it shows up there. */
export function listDefaults(list: string, me: string, today: string): Partial<IssueDraft> {
  switch (list) {
    case 'myday':
      return { myDay: today };
    case 'important':
      return { priority: 'high' };
    case 'planned':
      return { dueDate: today };
    case 'assigned':
      return { assigneeId: me };
    case 'tasks':
      return {};
    default:
      return { fixVersionId: list };
  }
}
