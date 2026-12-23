export type Role = 'owner' | 'admin' | 'editor' | 'commenter' | 'viewer';

export type ColumnCategory = 'todo' | 'progress' | 'done';

export type Priority = 'highest' | 'high' | 'medium' | 'low' | 'lowest';

export interface AppUser {
  uid: string;
  /** Numeric GitHub ID (as a string) — permissions are granted by it. */
  ghId: string;
  login: string;
  name: string;
  avatarUrl: string;
}

export interface MemberInfo {
  login: string;
  name: string;
  avatarUrl: string;
}

export interface Column {
  id: string;
  name: string;
  category: ColumnCategory;
  /** WIP limit (0 = unlimited). */
  wip: number;
}

export interface IssueType {
  id: string;
  name: string;
  /** Icon key from TYPE_GLYPHS (or an emoji). */
  icon: string;
  color: string;
  isEpic?: boolean;
  /** Description template, pre-filled when creating an issue of this type. */
  template?: string;
  /** Default checklist items. */
  checklist?: string[];
}

export type VersionStatus = 'unreleased' | 'released' | 'archived';

export interface Version {
  id: string;
  name: string;
  description: string;
  status: VersionStatus;
  startDate: string | null;
  releaseDate: string | null;
  /** To-do boards: the folder of the list (one of board.components), or ''. See lib/todo.ts. */
  folder: string;
}

/**
 * Issue fields a board can rename, plus "details" — the title of the fields panel in the issue dialog.
 * The keys match the Issue properties (and the field keys of history entries). Some fields exist only
 * on some kinds of boards (see OPTIONAL_FIELDS in lib/fields.ts).
 */
export type FieldKey =
  | 'details'
  | 'cover'
  | 'assigneeId'
  | 'reporterId'
  | 'priority'
  | 'type'
  | 'releaseDate'
  | 'labels'
  | 'components'
  | 'fixVersionId'
  | 'build'
  | 'epicId'
  | 'storyPoints'
  | 'estimate'
  | 'dueDate';

/** Custom field names of a board (only the renamed ones; the rest use the template's names). */
export type FieldNames = Partial<Record<FieldKey, string>>;

export interface Board {
  id: string;
  name: string;
  key: string;
  description: string;
  /** The project the board belongs to ("Home", "Work" or any typed text), or ''. */
  project: string;
  template: string;
  icon: string;
  color: string;
  ownerId: string;
  members: Record<string, Role>;
  memberIds: string[];
  memberInfo: Record<string, MemberInfo>;
  columns: Column[];
  issueTypes: IssueType[];
  labels: string[];
  components: string[];
  versions: Version[];
  fieldNames: FieldNames;
  issueCounter: number;
  /** Place in the board list, shared by its members (lowest first). Never moved: newest first. */
  rank: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export type LinkType = 'blocks' | 'blocked_by' | 'relates' | 'duplicates' | 'duplicated_by';

export interface IssueLink {
  type: LinkType;
  issueId: string;
}

export interface Issue {
  id: string;
  number: number;
  title: string;
  description: string;
  type: string;
  status: string;
  priority: Priority;
  assigneeId: string | null;
  reporterId: string;
  labels: string[];
  components: string[];
  fixVersionId: string | null;
  /** Game build the issue was found in or is checked on, as typed (game dev boards). */
  build: string;
  /** Cover picture (media boards): an https link, an uploaded image as a data: URL, or ''. See lib/cover.ts. */
  cover: string;
  /** When the movie, series or game comes out (media boards), YYYY-MM-DD. */
  releaseDate: string | null;
  epicId: string | null;
  storyPoints: number | null;
  estimate: string;
  dueDate: string | null;
  /** To-do boards: the day the task was put into "My Day" (it is there on that day only), YYYY-MM-DD. */
  myDay: string | null;
  checklist: ChecklistItem[];
  links: IssueLink[];
  rank: number;
  createdAt: number;
  updatedAt: number;
  resolvedAt: number | null;
  createdBy: string;
}

export type IssueDraft = Omit<Issue, 'id' | 'number' | 'createdAt' | 'updatedAt' | 'createdBy' | 'resolvedAt'> & {
  resolvedAt?: number | null;
};

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  createdAt: number;
  editedAt: number | null;
}

export interface HistoryChange {
  field: string;
  from: string;
  to: string;
}

export interface HistoryEntry {
  id: string;
  actorId: string;
  at: number;
  changes: HistoryChange[];
}

export type BoardDraft = Omit<Board, 'id' | 'ownerId' | 'members' | 'memberIds' | 'memberInfo' | 'issueCounter' | 'rank' | 'createdAt' | 'updatedAt'>;

/** Board structure without name, key and description (what a template provides). */
export type BoardSetup = Omit<BoardDraft, 'name' | 'key' | 'description'>;
