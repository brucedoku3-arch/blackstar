import test from 'node:test';
import assert from 'node:assert/strict';
import { getHoursUntilMorning } from './safehouseRuntime';

test('safehouse rest advances late-night time to the next morning', () => {
  assert.equal(getHoursUntilMorning(22), 9);
  assert.equal(getHoursUntilMorning(19.5), 11.5);
});

test('safehouse rest sleeps through the remaining day and reaches morning', () => {
  assert.equal(getHoursUntilMorning(10), 21);
  assert.equal(getHoursUntilMorning(15), 16);
});

test('safehouse rest schedules the following morning when already near wake time', () => {
  assert.equal(getHoursUntilMorning(7), 24);
  assert.equal(getHoursUntilMorning(6.5), 24.5);
  assert.equal(getHoursUntilMorning(7.1), 23.9);
});

test('safehouse rest normalizes wrapped and malformed clock values', () => {
  assert.equal(getHoursUntilMorning(30), 1);
  assert.equal(getHoursUntilMorning(Number.NaN), 13.5);
  assert.equal(getHoursUntilMorning(22, Number.POSITIVE_INFINITY), 9);
});
