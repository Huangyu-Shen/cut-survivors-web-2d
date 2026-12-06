import { describe, expect, it } from 'vitest';
import { makeEvents } from '../../../src/core';

describe('makeEvents', () => {
  it('keeps events in the order they were pushed', () => {
    const events = makeEvents(4);
    events.push(1, 10, 20, 3);
    events.push(2, 30, 40, 5);
    expect(events.length).toBe(2);
    expect([events.kind[1], events.x[1], events.y[1], events.value[1]]).toEqual([2, 30, 40, 5]);
  });

  it('drops and counts what does not fit, and starts over after clear', () => {
    const events = makeEvents(1);
    events.push(1, 0, 0, 0);
    events.push(1, 0, 0, 0);
    events.push(1, 0, 0, 0);
    expect([events.length, events.dropped]).toEqual([1, 2]);
    events.clear();
    expect([events.length, events.dropped]).toEqual([0, 0]);
  });
});
