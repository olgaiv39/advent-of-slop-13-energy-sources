import assert from 'node:assert/strict';
import test from 'node:test';
import { PortraitStorage, sessionKey } from '../src/session.ts';

const portrait = (n: number, title = '') => ({ values: Array(19).fill(n), title });
const bytes = (n: number, title = '') => JSON.stringify(portrait(n, title));
function device(initial: string | null) {
  let raw = initial;
  let writes = 0;
  let readFails = false;
  let writeFails = false;
  const slot = {
    getItem(key: string) {
      assert.equal(key, sessionKey);
      if (readFails) throw Error('Read denied');
      return raw;
    },
    setItem(key: string, value: string) {
      assert.equal(key, sessionKey);
      if (writeFails) throw Error('Write denied');
      raw = value;
      writes++;
    },
  };
  return {
    session: () => new PortraitStorage(() => slot as Storage),
    readFailure: (value: boolean) => { readFails = value; },
    writeFailure: (value: boolean) => { writeFails = value; },
    external: (value: string | null) => { raw = value; },
    get raw() { return raw; },
    get writes() { return writes; },
  };
}

test('historical unversioned record and Unicode title survive ordinary writes', () => {
  const title = 'Zażółć · Lea\u0301 · 東京 · 🧑🏽‍🎨';
  const initial = device(bytes(8, title));
  const owner = initial.session();
  assert.equal(owner.startup.kind, 'saved');
  assert.equal(owner.save(portrait(3, title)), true);
  assert.deepEqual(JSON.parse(initial.raw!), portrait(3, title));
  const unnamed = device(JSON.stringify({ values: portrait(1).values }));
  assert.equal(unnamed.session().startup.kind, 'saved');
  const empty = device(null);
  assert.equal(empty.session().save(portrait(0)), true);
});

test('failed startup cannot authorize automatic save after storage comes back', () => {
  const disk = device(bytes(4));
  disk.readFailure(true);
  const owner = disk.session();
  disk.readFailure(false);
  assert.equal(owner.save(portrait(0)), 'unavailable');
  assert.equal(disk.raw, bytes(4));
  assert.equal(disk.writes, 0);
  const reviewed = owner.review();
  assert.equal(owner.restore(reviewed), true);
  assert.equal(owner.save(portrait(8)), true);
});

test('decode damaged and unsupported records without forfeiting original bytes', () => {
  const mixed = JSON.stringify({values: [900], title: 'Recover me'});
  for (const [raw, kind] of [[mixed, 'damaged'], ['{', 'damaged'], [JSON.stringify({ version: 2, ...portrait(4) }), 'unsupported']]) {
    const disk = device(raw!);
    const owner = disk.session();
    assert.equal(owner.save(portrait(1)), kind);
    assert.equal(disk.raw, raw);
    if (raw === mixed) {
      assert.equal(owner.startup.kind, 'damaged');
      assert.deepEqual('draft' in owner.startup && owner.startup.draft, { values: undefined, title: 'Recover me' });
      assert.equal(owner.restore(owner.review()), true);
      assert.equal(owner.save(portrait(2)), 'damaged');
    }
    assert.equal(owner.replace(portrait(5), owner.review()), true);
    assert.equal(disk.raw, bytes(5));
  }
});

test('silent external modification and deletion invalidate automatic writes', () => {
  for (const newer of [bytes(6), null]) {
    const disk = device(bytes(5));
    const earlier = disk.session();
    disk.external(newer);
    assert.equal(earlier.save(portrait(9)), 'conflict');
    assert.equal(disk.raw, newer);
    assert.equal(earlier.save(portrait(8)), 'conflict');
  }
});

test('explicit replacement checks exact bytes and invalidates earlier consent after failures', () => {
  const disk = device(bytes(1));
  const owner = disk.session();
  const before = owner.review();
  disk.external(bytes(1) + ' ');
  assert.equal(owner.replace(portrait(2), before), 'conflict');
  assert.equal(disk.raw, bytes(1) + ' ');
  const closed = owner.review();
  const approved = owner.review();
  assert.equal(owner.replace(portrait(3), closed), 'conflict');
  disk.writeFailure(true);
  assert.equal(owner.replace(portrait(4), approved), 'write');
  disk.writeFailure(false);
  assert.equal(owner.replace(portrait(5), approved), 'conflict');
  assert.equal(owner.replace(portrait(6), owner.review()), true);
});

test('observed change invalidates consent and ownership even if earlier bytes return', () => {
  const disk = device(bytes(1));
  const owner = disk.session();
  const review = owner.review();
  owner.externalChange();
  assert.equal(owner.replace(portrait(2), review), 'conflict');
  assert.equal(owner.save(portrait(3)), 'conflict');
  assert.equal(disk.writes, 0);
});

test('recover from temporary read and write denial without losing latest pending work', () => {
  const disk = device(bytes(1));
  const owner = disk.session();
  disk.readFailure(true);
  assert.equal(owner.save(portrait(2)), 'unavailable');
  disk.readFailure(false);
  disk.writeFailure(true);
  assert.equal(owner.save(portrait(3)), 'write');
  assert.equal(disk.raw, bytes(1));
  disk.writeFailure(false);
  assert.equal(owner.save(portrait(4)), true);
  assert.equal(disk.raw, bytes(4));
});

test('denied access to the storage object leaves persistence unavailable', () => {
  const owner = new PortraitStorage(() => { throw Error('Storage access denied'); });
  assert.equal(owner.startup.kind, 'unavailable');
  assert.equal(owner.review().kind, 'unavailable');
  assert.equal(owner.save(portrait(3)), 'unavailable');
});
