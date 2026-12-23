import type { BoardSetup, Column, FieldKey, FieldNames, IssueType, Priority, Version } from './types';
import { lang } from './i18n';
import { addDays, monthName, todayISO, toISODate, uid } from './lib/utils';
import { EN_TEMPLATES } from './locales/templates.en';
import { UK_TEMPLATES } from './locales/templates.uk';

/**
 * Board templates. The structure (ids, categories, icons, colors, dates) lives here;
 * all user-visible text comes from src/locales/templates.<lang>.ts.
 */

/** The views of a board (its menu items and URL segments). */
export type ViewId = 'board' | 'list' | 'calendar' | 'progress' | 'releases' | 'members' | 'settings';
export const VIEW_IDS: readonly ViewId[] = ['board', 'list', 'calendar', 'progress', 'releases', 'members', 'settings'];

export interface SampleIssue {
  title: string;
  type: string; // issue type id
  status: string; // column id
  priority?: Priority;
  description?: string;
  labels?: string[];
  components?: string[];
  version?: string; // version id ('$m0', '$m1'… = generated months)
  build?: string;
  released?: string; // release date, YYYY-MM-DD
  releaseInDays?: number; // release date counted from today
  epic?: string; // title of an epic from the same list
  storyPoints?: number;
  estimate?: string;
  dueInDays?: number;
  myDay?: boolean; // in today's "My Day"
  checklist?: [string, boolean][];
  assignToMe?: boolean;
}

export interface TypeText {
  name: string;
  template?: string;
  checklist?: string[];
}

export interface TemplateContent<C extends string, T extends string, V extends string = never> {
  name: string;
  description: string;
  columns: Record<C, string>;
  types: Record<T, TypeText>;
  labels: string[];
  components: string[];
  versions: Record<V, { name: string; description: string }>;
  /** Names of the issue fields that suit this kind of board (the rest keep the generic names). */
  fields?: FieldNames;
  /** Examples shown in empty fields, where the generic ones would not fit. */
  hints?: Partial<Record<FieldKey, string>>;
  /** Names of field values that suit this kind of board (see FieldValues). */
  values?: FieldValues;
  /** Menu names of views that suit this kind of board ("Milestones" for the releases of game dev). */
  viewNames?: Partial<Record<ViewId, string>>;
  samples: SampleIssue[];
}

/** A template's own names for field values (the rest keep the generic ones). */
export interface FieldValues {
  /** The priority levels ("Can't wait" … "Someday" for an interest). */
  priority?: Partial<Record<Priority, string>>;
  /** An empty assignee ("Nobody yet" instead of "Unassigned"). */
  nobody?: string;
  /** The button that makes you the assignee ("For me" instead of "Assign to me"). */
  me?: string;
}

export interface TemplateTexts {
  gamedev: TemplateContent<'backlog' | 'todo' | 'progress' | 'review' | 'qa' | 'done', 'epic' | 'feature' | 'bug' | 'task' | 'art' | 'audio' | 'level' | 'design' | 'techdebt', 'proto' | 'slice' | 'alpha' | 'beta' | 'release'>;
  home: TemplateContent<'ideas' | 'planned' | 'week' | 'doing' | 'waiting' | 'done', 'goal' | 'chore' | 'shopping' | 'repair' | 'finance' | 'health' | 'event' | 'learn'> & { monthDescription: string };
  software: TemplateContent<'todo' | 'progress' | 'review' | 'done', 'epic' | 'story' | 'task' | 'bug', 'v1' | 'v1_1'>;
  todo: TemplateContent<'todo' | 'done', 'task', 'groceries' | 'house' | 'project'>;
  blank: TemplateContent<'todo' | 'progress' | 'done', 'epic' | 'task' | 'bug'>;
  media: TemplateContent<'soon' | 'wishlist' | 'next' | 'progress' | 'done' | 'dropped', 'franchise' | 'movie' | 'series' | 'game'> & { monthDescription: string };
}

export interface BoardTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  defaultKey: string;
  /** Field names of boards made from this template, in the UI language (see fieldName()). */
  fields: FieldNames;
  /** Fields that only boards of this kind have (see OPTIONAL_FIELDS in lib/fields.ts). */
  extraFields?: FieldKey[];
  /** Fields that boards of this kind do without (see hasField()). */
  hiddenFields?: FieldKey[];
  /** Examples for empty fields (see fieldHint()). */
  hints?: Partial<Record<FieldKey, string>>;
  /** Names of field values (see priorityLabel(), nobodyLabel(), assignToMeLabel()). */
  values?: FieldValues;
  /** The views in the board menu, in VIEW_IDS order; all of them when omitted (see boardViews()). */
  views?: readonly ViewId[];
  /** Menu names of views (see viewName()). */
  viewNames?: Partial<Record<ViewId, string>>;
  /** Story points are a rating here, not an amount of work (see pointsAreRating()). */
  pointsAreRating?: boolean;
  build: () => { draft: BoardSetup; samples: SampleIssue[] };
}

const TEXT: TemplateTexts = lang === 'uk' ? UK_TEMPLATES : EN_TEMPLATES;

const col = (id: string, name: string, category: Column['category'], wip = 0): Column => ({ id, name, category, wip });

function type(text: TypeText, id: string, icon: string, color: string, isEpic = false): IssueType {
  const it: IssueType = { id, name: text.name, icon, color };
  if (isEpic) it.isEpic = true;
  if (text.template) it.template = text.template;
  if (text.checklist?.length) it.checklist = text.checklist;
  return it;
}

function version(id: string, text: { name: string; description: string }, status: Version['status'], startDate: string | null, releaseDate: string | null, folder = ''): Version {
  return { id, name: text.name, description: text.description, status, startDate, releaseDate, folder };
}

// ---------------------------------------------------------------------------
// Game development
// ---------------------------------------------------------------------------

const gameDev: BoardTemplate = {
  id: 'gamedev',
  name: TEXT.gamedev.name,
  description: TEXT.gamedev.description,
  fields: TEXT.gamedev.fields ?? {},
  extraFields: ['build'],
  // Planned by milestones (the releases view), not by dates on a calendar.
  views: ['board', 'list', 'progress', 'releases', 'members', 'settings'],
  viewNames: TEXT.gamedev.viewNames,
  icon: '🎮',
  color: '#6E5DC6',
  defaultKey: 'GAME',
  build: () => {
    const x = TEXT.gamedev;
    const t = todayISO();
    return {
      draft: {
        template: 'gamedev',
        icon: '🎮',
        color: '#6E5DC6',
        columns: [
          col('backlog', x.columns.backlog, 'todo'),
          col('todo', x.columns.todo, 'todo'),
          col('progress', x.columns.progress, 'progress', 5),
          col('review', x.columns.review, 'progress'),
          col('qa', x.columns.qa, 'progress'),
          col('done', x.columns.done, 'done'),
        ],
        issueTypes: [
          type(x.types.epic, 'epic', 'epic', '#904EE2', true),
          type(x.types.feature, 'feature', 'story', '#22A06B'),
          type(x.types.bug, 'bug', 'bug', '#E2483D'),
          type(x.types.task, 'task', 'task', '#1D7AFC'),
          type(x.types.art, 'art', 'art', '#CD519D'),
          type(x.types.audio, 'audio', 'audio', '#1D9AAA'),
          type(x.types.level, 'level', 'map', '#E56910'),
          type(x.types.design, 'design', 'puzzle', '#B38600'),
          type(x.types.techdebt, 'techdebt', 'gear', '#626F86'),
        ],
        labels: x.labels,
        components: x.components,
        versions: [
          version('v-proto', x.versions.proto, 'released', addDays(t, -45), addDays(t, -10)),
          version('v-slice', x.versions.slice, 'unreleased', addDays(t, -10), addDays(t, 30)),
          version('v-alpha', x.versions.alpha, 'unreleased', null, addDays(t, 90)),
          version('v-beta', x.versions.beta, 'unreleased', null, addDays(t, 150)),
          version('v-1-0', x.versions.release, 'unreleased', null, addDays(t, 210)),
        ],
        fieldNames: {},
        project: '',
      },
      samples: x.samples,
    };
  },
};

// ---------------------------------------------------------------------------
// Home & life
// ---------------------------------------------------------------------------

/** Versions for the current and the next two months. */
function monthVersions(description: string): Version[] {
  const now = new Date();
  const res: Version[] = [];
  for (let i = 0; i < 3; i++) {
    const start = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    res.push({
      id: `m-${start.getFullYear()}-${start.getMonth() + 1}`,
      name: `${monthName(start)} ${start.getFullYear()}`,
      description,
      status: 'unreleased',
      startDate: toISODate(start),
      releaseDate: toISODate(end),
      folder: '',
    });
  }
  return res;
}

/** Samples refer to the generated months as '$m0', '$m1', '$m2'. */
function withMonthIds(samples: SampleIssue[], versions: Version[]): SampleIssue[] {
  const ids: Record<string, string> = { $m0: versions[0].id, $m1: versions[1].id, $m2: versions[2].id };
  return samples.map((s) => (s.version && ids[s.version] ? { ...s, version: ids[s.version] } : s));
}

const home: BoardTemplate = {
  id: 'home',
  name: TEXT.home.name,
  description: TEXT.home.description,
  fields: TEXT.home.fields ?? {},
  // Everything: the calendar shows what is due when, the releases view holds the months.
  viewNames: TEXT.home.viewNames,
  icon: '🏠',
  color: '#22A06B',
  defaultKey: 'HOME',
  build: () => {
    const x = TEXT.home;
    const versions = monthVersions(x.monthDescription);
    return {
      draft: {
        template: 'home',
        icon: '🏠',
        color: '#22A06B',
        columns: [
          col('ideas', x.columns.ideas, 'todo'),
          col('planned', x.columns.planned, 'todo'),
          col('week', x.columns.week, 'todo', 7),
          col('doing', x.columns.doing, 'progress', 3),
          col('waiting', x.columns.waiting, 'progress'),
          col('done', x.columns.done, 'done'),
        ],
        issueTypes: [
          type(x.types.goal, 'goal', 'flag', '#904EE2', true),
          type(x.types.chore, 'chore', 'task', '#1D7AFC'),
          type(x.types.shopping, 'shopping', 'cart', '#22A06B'),
          type(x.types.repair, 'repair', 'wrench', '#E56910'),
          type(x.types.finance, 'finance', 'coin', '#B38600'),
          type(x.types.health, 'health', 'heart', '#E2483D'),
          type(x.types.event, 'event', 'calendar', '#1D9AAA'),
          type(x.types.learn, 'learn', 'book', '#6E5DC6'),
        ],
        labels: x.labels,
        components: x.components,
        versions,
        fieldNames: {},
        project: '',
      },
      samples: withMonthIds(x.samples, versions),
    };
  },
};

// ---------------------------------------------------------------------------
// Software development (Scrum-lite)
// ---------------------------------------------------------------------------

const software: BoardTemplate = {
  id: 'software',
  name: TEXT.software.name,
  description: TEXT.software.description,
  fields: TEXT.software.fields ?? {},
  // Planned by releases, not by dates on a calendar.
  views: ['board', 'list', 'progress', 'releases', 'members', 'settings'],
  icon: '💻',
  color: '#1D7AFC',
  defaultKey: 'DEV',
  build: () => {
    const x = TEXT.software;
    const t = todayISO();
    return {
      draft: {
        template: 'software',
        icon: '💻',
        color: '#1D7AFC',
        columns: [col('todo', x.columns.todo, 'todo'), col('progress', x.columns.progress, 'progress', 4), col('review', x.columns.review, 'progress'), col('done', x.columns.done, 'done')],
        issueTypes: [
          type(x.types.epic, 'epic', 'epic', '#904EE2', true),
          type(x.types.story, 'story', 'story', '#22A06B'),
          type(x.types.task, 'task', 'task', '#1D7AFC'),
          type(x.types.bug, 'bug', 'bug', '#E2483D'),
        ],
        labels: x.labels,
        components: x.components,
        versions: [version('v1', x.versions.v1, 'unreleased', t, addDays(t, 14)), version('v1-1', x.versions.v1_1, 'unreleased', addDays(t, 14), addDays(t, 28))],
        fieldNames: {},
        project: '',
      },
      samples: x.samples,
    };
  },
};

// ---------------------------------------------------------------------------
// Movies, series and games
// ---------------------------------------------------------------------------

const media: BoardTemplate = {
  id: 'media',
  name: TEXT.media.name,
  description: TEXT.media.description,
  fields: TEXT.media.fields ?? {},
  hints: TEXT.media.hints,
  values: TEXT.media.values,
  // The calendar shows release dates; the releases view holds the months of the "Plan for" field.
  viewNames: TEXT.media.viewNames,
  extraFields: ['cover', 'releaseDate'],
  pointsAreRating: true,
  icon: '🍿',
  color: '#AE4787',
  defaultKey: 'MEDIA',
  build: () => {
    const x = TEXT.media;
    const versions = monthVersions(x.monthDescription);
    return {
      draft: {
        template: 'media',
        icon: '🍿',
        color: '#AE4787',
        // The wishlist comes first: new items go into the first column.
        columns: [
          col('wishlist', x.columns.wishlist, 'todo'),
          col('soon', x.columns.soon, 'todo'),
          col('next', x.columns.next, 'todo'),
          col('progress', x.columns.progress, 'progress', 3),
          col('done', x.columns.done, 'done'),
          col('dropped', x.columns.dropped, 'done'),
        ],
        issueTypes: [
          type(x.types.franchise, 'franchise', 'star', '#904EE2', true),
          type(x.types.movie, 'movie', 'film', '#E2483D'),
          type(x.types.series, 'series', 'tv', '#1D7AFC'),
          type(x.types.game, 'game', 'gamepad', '#22A06B'),
        ],
        labels: x.labels,
        components: x.components,
        versions,
        fieldNames: {},
        project: '',
      },
      samples: withMonthIds(x.samples, versions),
    };
  },
};

// ---------------------------------------------------------------------------
// To-do list (see lib/todo.ts)
// ---------------------------------------------------------------------------

const todo: BoardTemplate = {
  id: 'todo',
  name: TEXT.todo.name,
  description: TEXT.todo.description,
  fields: TEXT.todo.fields ?? {},
  hiddenFields: ['reporterId', 'priority', 'type', 'components', 'epicId', 'storyPoints', 'estimate'],
  views: ['board', 'calendar', 'members', 'settings'],
  viewNames: TEXT.todo.viewNames,
  icon: '✅',
  color: '#1D9AAA',
  defaultKey: 'TODO',
  build: () => {
    const x = TEXT.todo;
    const [home, work] = x.components;
    return {
      draft: {
        template: 'todo',
        icon: '✅',
        color: '#1D9AAA',
        columns: [col('todo', x.columns.todo, 'todo'), col('done', x.columns.done, 'done')],
        issueTypes: [type(x.types.task, 'task', 'task', '#1D7AFC')],
        labels: x.labels,
        components: x.components,
        versions: [
          version('l-groceries', x.versions.groceries, 'unreleased', null, null, home),
          version('l-house', x.versions.house, 'unreleased', null, null, home),
          version('l-project', x.versions.project, 'unreleased', null, null, work),
        ],
        fieldNames: {},
        project: '',
      },
      samples: x.samples,
    };
  },
};

// ---------------------------------------------------------------------------
// Blank
// ---------------------------------------------------------------------------

const blank: BoardTemplate = {
  id: 'blank',
  name: TEXT.blank.name,
  description: TEXT.blank.description,
  fields: TEXT.blank.fields ?? {},
  icon: '📋',
  color: '#626F86',
  defaultKey: 'KB',
  build: () => {
    const x = TEXT.blank;
    return {
      draft: {
        template: 'blank',
        icon: '📋',
        color: '#626F86',
        columns: [col('todo', x.columns.todo, 'todo'), col('progress', x.columns.progress, 'progress'), col('done', x.columns.done, 'done')],
        issueTypes: [type(x.types.epic, 'epic', 'epic', '#904EE2', true), type(x.types.task, 'task', 'task', '#1D7AFC'), type(x.types.bug, 'bug', 'bug', '#E2483D')],
        labels: x.labels,
        components: x.components,
        versions: [],
        fieldNames: {},
        project: '',
      },
      samples: x.samples,
    };
  },
};

export const TEMPLATES: BoardTemplate[] = [gameDev, home, todo, software, media, blank];

/** The views in the menu of a board made from this template (all of them for unknown templates). */
export function boardViews(template: string): readonly ViewId[] {
  return TEMPLATES.find((x) => x.id === template)?.views ?? VIEW_IDS;
}

/** A view's own menu name on boards of this template, if it has one (in the viewer's language). */
export function viewName(template: string, view: ViewId): string | undefined {
  return TEMPLATES.find((x) => x.id === template)?.viewNames?.[view];
}

export function newColumnId(): string {
  return 'c-' + uid(6);
}
