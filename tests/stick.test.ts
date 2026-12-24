import assert from 'node:assert/strict';
import { test } from 'node:test';
import { push } from '../src/stick.ts';

const idle = { steer: 0, gas: false, brake: false };

test('direcional: frente acelera, trás freia, lados viram', () => {
  assert.deepEqual(push(0, 0, idle), idle);
  assert.deepEqual(push(0, -1, idle), { steer: 0, gas: true, brake: false });
  assert.deepEqual(push(0, 1, idle), { steer: 0, gas: false, brake: true });
  assert.equal(push(-1, 0, idle).steer, -1);
  assert.equal(push(1, 0, idle).steer, 1);
});

test('direcional: na diagonal vira e acelera, ou vira e freia, ao mesmo tempo', () => {
  const d = Math.SQRT1_2, up = push(d, -d, idle), back = push(-d, d, idle);
  assert.ok(up.gas && !up.brake && up.steer > 0.75);
  assert.ok(back.brake && !back.gas && back.steer < -0.75);
});

test('direcional: volante proporcional, e o acelerador não escapa no meio da curva', () => {
  assert.equal(push(0.1, -1, idle).steer, 0);
  const some = push(0.4, -0.9, idle).steer, more = push(0.6, -0.8, idle).steer;
  assert.ok(some > 0 && some < more && more < 1);
  const gas = push(0, -1, idle);
  assert.ok(push(0.98, -0.15, gas).gas);
  assert.ok(!push(0.98, -0.15, idle).gas);
  assert.ok(!push(1, 0, gas).gas);
});
