export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Map an integer run total for an over to one of the 3 prediction buckets.
 */
export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Score a locked fan prediction against actual runs scored in that over.
 * +10 exact bucket match, +3 adjacent bucket, 0 otherwise.
 */
export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const predIndex = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIndex = PREDICTION_BUCKETS.indexOf(actualBucket);

  if (predIndex === -1 || actualIndex === -1) {
    return { actualBucket, points: 0 };
  }

  const diff = Math.abs(predIndex - actualIndex);
  if (diff === 0) return { actualBucket, points: 10 };
  if (diff === 1) return { actualBucket, points: 3 };
  return { actualBucket, points: 0 };
}
