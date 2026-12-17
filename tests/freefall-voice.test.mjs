import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../freefall-voice.js', import.meta.url), 'utf8');

function fixture() {
  const recognizers = [];
  const timers = new Map();
  const heard = [];
  const partials = [];
  const states = [];
  const scope = {
    navigator: { language: 'en-US' },
    setTimeout(run) { const id = Symbol(); timers.set(id, run); return id; },
    clearTimeout(id) { timers.delete(id); },
    SpeechRecognition: class {
      constructor() { recognizers.push(this); }
      start() { this.onstart?.(); }
      abort() { this.onend?.(); }
    }
  };
  scope.window = scope;
  vm.runInNewContext(source, scope);
  const controller = new scope.FreefallVoiceSession({
    final: words => heard.push(words), interim: words => partials.push(words),
    state: state => states.push(state), interrupt() {}
  });
  return { controller, recognizers, timers, heard, partials, states };
}

const phrase = (text, isFinal) => Object.assign([{ transcript: text }], { isFinal });

test('live voice dispatches consecutive phrases once and resumes after the browser ends recognition', () => {
  const { controller, recognizers, timers, heard, partials } = fixture();
  controller.start();
  const [rec] = recognizers;
  assert.equal(rec.continuous, true);
  assert.equal(rec.interimResults, true);
  rec.onresult({ resultIndex: 0, results: [phrase('play e', false)] });
  assert.equal(partials.at(-1), 'play e');
  assert.deepEqual(heard, []);
  const first = phrase('play e4', true);
  rec.onresult({ resultIndex: 0, results: [first] });
  rec.onresult({ resultIndex: 0, results: [first, phrase('knight to f3', true)] });
  assert.deepEqual(heard, ['play e4', 'knight to f3']);
  rec.onend();
  assert.equal(timers.size, 1);
  const [resume] = timers.values();
  resume();
  assert.equal(recognizers.length, 2);
  recognizers[1].onresult({ resultIndex: 0, results: [phrase('undo', true)] });
  assert.deepEqual(heard, ['play e4', 'knight to f3', 'undo']);
  controller.stop();
  recognizers[1].onresult({ resultIndex: 0, results: [phrase('stale callback', true)] });
  assert.equal(controller.active, false);
  assert.equal(timers.size, 0);
  assert.deepEqual(heard, ['play e4', 'knight to f3', 'undo']);
});

test('a microphone permission denial stops the session without retrying', () => {
  const { controller, recognizers, timers, states } = fixture();
  controller.start();
  recognizers[0].onerror({ error: 'not-allowed' });
  assert.equal(controller.active, false);
  assert.equal(timers.size, 0);
  assert.match(states.at(-1), /not-allowed/);
});
