/**
 * Accumulates SpeechRecognition results and ensures at most ONE submission
 * per completed voice utterance (on `onend`).
 */
export function createVoiceSessionController({
  onTranscriptChange,
  onListeningChange,
  onNotice,
  onSubmitFinal,
  isSubmitting,
}) {
  let finalTranscript = '';
  let latestTranscript = '';
  let hadError = false;
  let submitted = false;

  return {
    handleStart() {
      finalTranscript = '';
      latestTranscript = '';
      hadError = false;
      submitted = false;
      onNotice?.('');
      onListeningChange?.(true);
    },

    handleResult(event) {
      const results = event?.results;
      if (!results) return;

      let combined = '';
      const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0;

      for (let i = startIdx; i < results.length; i++) {
        const segment = results[i]?.[0]?.transcript || '';
        if (results[i]?.isFinal) {
          finalTranscript = `${finalTranscript} ${segment}`.trim();
        }
      }

      for (let i = 0; i < results.length; i++) {
        const segment = results[i]?.[0]?.transcript || '';
        if (segment) combined = `${combined} ${segment}`.trim();
      }

      if (combined) {
        latestTranscript = combined;
        onTranscriptChange?.(combined);
      }
    },

    handleError(event) {
      hadError = true;
      onListeningChange?.(false);
      const errCode = event?.error || 'unknown';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        onNotice?.(
          'Microphone permission denied. Allow mic access in browser settings or type your question.'
        );
      } else if (errCode === 'no-speech') {
        onNotice?.('No speech detected. Please try speaking again.');
      } else if (errCode === 'network') {
        onNotice?.('Speech recognition network error. Please type your question.');
      } else {
        onNotice?.(`Voice input error (${errCode}). Please type your question.`);
      }
    },

    handleEnd() {
      onListeningChange?.(false);
      if (hadError || submitted) return;

      const textToSubmit = (finalTranscript || latestTranscript).trim();
      finalTranscript = '';
      latestTranscript = '';

      if (!textToSubmit) {
        onNotice?.('No speech detected. Please try again or type your question.');
        return;
      }

      if (isSubmitting?.()) return;

      submitted = true;
      onTranscriptChange?.(textToSubmit);
      onSubmitFinal?.(textToSubmit);
    },
  };
}
