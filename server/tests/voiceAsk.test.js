import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoiceSessionController } from '../../client/src/utils/voiceRecognition.js';

function makeResult(transcript, isFinal) {
  const item = [{ transcript }];
  item.isFinal = isFinal;
  return item;
}

test('Voice Ask: accumulates intermediate + final results and submits exactly once on onend', () => {
  const submitted = [];
  const transcripts = [];
  const listeningStates = [];
  const notices = [];

  const controller = createVoiceSessionController({
    onTranscriptChange: (t) => transcripts.push(t),
    onListeningChange: (v) => listeningStates.push(v),
    onNotice: (n) => notices.push(n),
    onSubmitFinal: (t) => submitted.push(t),
    isSubmitting: () => false,
  });

  controller.handleStart();

  // Simulate multiple intermediate and final speech recognition events for ONE question
  controller.handleResult({
    resultIndex: 0,
    results: [makeResult('What is', false)],
  });
  controller.handleResult({
    resultIndex: 0,
    results: [makeResult('What is the', false)],
  });
  controller.handleResult({
    resultIndex: 0,
    results: [makeResult('What is the current', true)],
  });
  controller.handleResult({
    resultIndex: 1,
    results: [makeResult('What is the current', true), makeResult('score?', true)],
  });

  // Still zero submissions before onend
  assert.equal(submitted.length, 0);

  // Recognition finishes
  controller.handleEnd();
  // Calling handleEnd again must not double-submit
  controller.handleEnd();

  assert.deepEqual(submitted, ['What is the current score?']);
  assert.equal(listeningStates[0], true);
  assert.equal(listeningStates[listeningStates.length - 1], false);
  assert.equal(notices.filter(Boolean).length, 0);
});

test('Voice Ask: multiple sequential spoken questions produce exactly one submission each', () => {
  const submitted = [];
  let busy = false;

  function runQuestion(text) {
    const c = createVoiceSessionController({
      onTranscriptChange: () => {},
      onListeningChange: () => {},
      onNotice: () => {},
      onSubmitFinal: (t) => {
        busy = true;
        submitted.push(t);
        busy = false;
      },
      isSubmitting: () => busy,
    });
    c.handleStart();
    c.handleResult({ resultIndex: 0, results: [makeResult(text, false)] });
    c.handleResult({ resultIndex: 0, results: [makeResult(text, true)] });
    c.handleEnd();
  }

  runQuestion('Who is the top scorer?');
  runQuestion('How many wickets fell?');

  assert.deepEqual(submitted, ['Who is the top scorer?', 'How many wickets fell?']);
});

test('Voice Ask: handles empty speech and microphone permission denial without submitting', () => {
  const submitted = [];
  const notices = [];

  // 1. Empty speech
  const emptyCtrl = createVoiceSessionController({
    onTranscriptChange: () => {},
    onListeningChange: () => {},
    onNotice: (n) => { if (n) notices.push(n); },
    onSubmitFinal: (t) => submitted.push(t),
    isSubmitting: () => false,
  });
  emptyCtrl.handleStart();
  emptyCtrl.handleEnd();

  assert.equal(submitted.length, 0);
  assert.match(notices[0], /No speech detected/i);

  // 2. Permission denied
  const deniedCtrl = createVoiceSessionController({
    onTranscriptChange: () => {},
    onListeningChange: () => {},
    onNotice: (n) => { if (n) notices.push(n); },
    onSubmitFinal: (t) => submitted.push(t),
    isSubmitting: () => false,
  });
  deniedCtrl.handleStart();
  deniedCtrl.handleError({ error: 'not-allowed' });
  deniedCtrl.handleEnd();

  assert.equal(submitted.length, 0);
  assert.match(notices[1], /Microphone permission denied/i);
});
