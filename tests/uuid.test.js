import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { uuid } from '../src/lib/uuid.js';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('uuid v4 anche senza crypto.randomUUID (iPhone via http)', () => {
  const senzaRandomUUID = { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) };
  const ids = new Set();
  for (let i = 0; i < 1000; i++) {
    const id = uuid(senzaRandomUUID);
    assert.match(id, V4);
    ids.add(id);
  }
  assert.equal(ids.size, 1000);
});

test('uuid usa randomUUID quando c\'è', () => {
  assert.match(uuid(), V4);
});
