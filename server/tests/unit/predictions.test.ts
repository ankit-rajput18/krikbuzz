import { describe, expect, it } from 'vitest';
import {
  bucketForRuns,
  isOverLocked,
  scorePrediction,
} from '../../src/services/predictionService.js';

describe('predictionService', () => {
  it('classifies run buckets accurately', () => {
    expect(bucketForRuns(0)).toBe('0-5');
    expect(bucketForRuns(5)).toBe('0-5');
    expect(bucketForRuns(6)).toBe('6-10');
    expect(bucketForRuns(10)).toBe('6-10');
    expect(bucketForRuns(11)).toBe('11+');
    expect(bucketForRuns(24)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, and 0 for opposite bucket', () => {
    expect(scorePrediction('0-5', 3)).toEqual({ actualBucket: '0-5', points: 10 });
    expect(scorePrediction('0-5', 8)).toEqual({ actualBucket: '6-10', points: 3 });
    expect(scorePrediction('0-5', 14)).toEqual({ actualBucket: '11+', points: 0 });
    expect(scorePrediction('6-10', 2)).toEqual({ actualBucket: '0-5', points: 3 });
    expect(scorePrediction('6-10', 10)).toEqual({ actualBucket: '6-10', points: 10 });
    expect(scorePrediction('6-10', 11)).toEqual({ actualBucket: '11+', points: 3 });
    expect(scorePrediction('11+', 15)).toEqual({ actualBucket: '11+', points: 10 });
    expect(scorePrediction('11+', 7)).toEqual({ actualBucket: '6-10', points: 3 });
    expect(scorePrediction('11+', 1)).toEqual({ actualBucket: '0-5', points: 0 });
  });

  it('locks overs once started or passed', () => {
    expect(isOverLocked(1, 0, 1, 1)).toBe(false);
    expect(isOverLocked(1, 1, 1, 1)).toBe(true);
    expect(isOverLocked(1, 1, 1, 2)).toBe(false);
    expect(isOverLocked(2, 0, 1, 5)).toBe(true);
    expect(isOverLocked(2, 0, 2, 1)).toBe(false);
  });
});
