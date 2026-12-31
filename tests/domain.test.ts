import assert from 'node:assert/strict';
import test from 'node:test';
import { Buffer } from 'node:buffer';
import { fromHash, neutral, presets, toHash, valuesFrom } from '../src/sources.ts';
import { compose } from '../src/portrait.ts';

const minimum = Array(19).fill(-100);
const maximum = Array(19).fill(100);
const rising = Array.from({ length: 19 }, (_, i) => i * 10 - 90);
const known = '#energy-v1=' + Buffer.from(rising.map(n => n + 100)).toString('base64url');

test('historical V1 field order, all byte values, canonical writing and defensive copies', () => {
  assert.deepEqual(fromHash(known), rising);
  assert.equal(toHash(rising), known);
  for (let n = -100; n <= 100; n++) {
    const input = Array.from({ length: 19 }, (_, i) => ((n + 100 + 11 * i) % 201) - 100);
    const encoded = Buffer.from(input.map(v => v + 100)).toString('base64url');
    assert.equal(toHash(input), '#energy-v1=' + encoded);
    assert.deepEqual(fromHash('#energy-v1=' + encoded), input);
    const decoded = valuesFrom(input)!;
    input[0] = 900;
    assert.notEqual(decoded[0], input[0]);
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const last = alphabet.indexOf(known.at(-1)!);
  assert.equal(last % 16, 0);
  assert.equal(toHash(fromHash(known.slice(0, -1) + alphabet[last + 1])!), known);
  assert.notEqual(toHash(rising.toReversed()), known);
});

test('V1 rejects malformed, conflicting and out-of-range data before composition', () => {
  const packedOutOfRange = Buffer.from([201, ...Buffer.alloc(18)]).toString('base64url');
  for (const hash of ['', '#energy-v1=', '#energy-v2='+known.split('=')[1], known.slice(0, -1),
    known+'=', known+'&'+known.slice(1), known+'🪴', known+'#', '#energy-v1='+packedOutOfRange, '#energy-v1='+'a'.repeat(10000)]) {
    assert.equal(fromHash(hash), null, hash.slice(0, 60));
  }
  for (const invalid of [null, [], Array(18).fill(0), Array(19), Array(20).fill(0), [...rising.slice(1), NaN],
    [...rising.slice(1), Infinity], [...rising.slice(1), .5], [...rising.slice(1), -101],
    [...rising.slice(1), 101], [...rising.slice(1), '5']]) assert.equal(valuesFrom(invalid), null);
});

test('independent composition contracts preserve authored signed inputs and geometry bounds', () => {
  for (const [vector, sign] of [[minimum, -1], [neutral(), 0], [maximum, 1]] as const) {
    const model = compose(vector);
    assert.deepEqual([model.physical,model.emotional,model.intellect,model.charge,model.material],
      [sign,sign,sign,sign,Math.abs(sign)]);
  }
  const empty = compose(neutral());
  for (let index = 0; index < 19; index++) {
    const vector = neutral();
    vector[index] = 100;
    const model = compose(vector);
    assert.equal(model.charge, (100 / 19) / 100);
    assert.equal(model.material, model.charge);
    assert.equal(model.physical > 0, index < 6);
    assert.equal(model.emotional > 0, index >= 6 && index < 13);
    assert.equal(model.intellect > 0, index >= 13);
    if (index === 2) assert(model.warm > empty.warm + .1);
    if (index === 3) assert(model.warm < empty.warm);
  }
  for (const vector of [minimum, maximum, rising, rising.toReversed(), ...presets.map(preset => preset.values)]) {
    const state = compose(vector);
    assert.deepEqual(state, compose(fromHash(toHash(vector))!));
    assert.deepEqual(state, compose([...vector]));
    assert(state.fit > 0 && state.fit <= 1);
    assert(state.colors.flat().every(channel => Number.isFinite(channel) && channel >= 0 && channel <= 255));
  }
});
