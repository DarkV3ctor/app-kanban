import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PROJECT, normalizeBoard } from '../../src/lib/normalize.ts';

test('boards that were never moved are listed newest first; a stored rank wins', () => {
  const boards = [
    normalizeBoard({ createdAt: 1000 }, 'old'),
    normalizeBoard({ createdAt: 3000 }, 'new'),
    normalizeBoard({ createdAt: 9000, rank: -2000 }, 'moved'),
    normalizeBoard({ createdAt: 500, rank: 'first' }, 'malformed'),
  ];
  assert.deepEqual(boards.sort((a, b) => a.rank - b.rank).map((b) => b.id), ['new', 'moved', 'old', 'malformed']);
});

test('the project label is optional, trimmed and limited in length', () => {
  assert.equal(normalizeBoard({}, 'b').project, '');
  assert.equal(normalizeBoard({ project: 7 }, 'b').project, '');
  assert.equal(normalizeBoard({ project: ' Home ' }, 'b').project, 'Home');
  assert.equal(normalizeBoard({ project: 'x'.repeat(99) }, 'b').project.length, MAX_PROJECT);
});
