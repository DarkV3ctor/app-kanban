import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inList, listDefaults } from '../../src/lib/todo.ts';
import { normalizeBoard, normalizeIssue } from '../../src/lib/normalize.ts';

const TODAY = '2026-12-23';
const LISTS = ['myday', 'important', 'planned', 'assigned', 'tasks', 'l-home'];
const board = normalizeBoard({ template: 'todo', components: ['Home'], versions: [{ id: 'l-home', name: 'Chores', folder: 'Home' }] }, 'b');
const listsOf = (fields: object) => LISTS.filter((l) => inList(board, normalizeIssue(fields, 'i'), l, 'me', TODAY));

test('a task added in a list shows up in that list', () => {
  for (const list of LISTS) assert.ok(listsOf(listDefaults(list, 'me', TODAY)).includes(list), list);
});

test('My Day holds only the tasks added today', () => {
  assert.deepEqual(listsOf({ myDay: TODAY }), ['myday', 'tasks']);
  assert.deepEqual(listsOf({ myDay: '2026-12-22' }), ['tasks']);
  assert.deepEqual(listsOf({ myDay: 'today' }), ['tasks']);
});

test('a task whose list was deleted is found in Tasks', () => {
  assert.deepEqual(listsOf({ fixVersionId: 'l-home' }), ['l-home']);
  assert.deepEqual(listsOf({ fixVersionId: 'l-gone' }), ['tasks']);
});

test('lists keep their folder; versions saved before folders have none', () => {
  assert.equal(board.versions[0].folder, 'Home');
  assert.equal(normalizeBoard({ versions: [{ id: 'v', name: '1.0' }] }, 'b').versions[0].folder, '');
});
