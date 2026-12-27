import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampScore,
  computeMostCommonError,
  countBySeverity,
  getQualityGrade,
  selectRecommendedExercises,
} from './qualityMetrics';
import type { BugReportItem, HistoryRecord } from '../shared/types';

test('countBySeverity totals critical, warning, and suggestion items', () => {
  const bugs: BugReportItem[] = [
    {
      id: '1',
      title: 'ZeroDivisionError',
      category: 'ZeroDivisionError',
      severity: 'critical',
      line: 3,
      problematicCode: 'x / 0',
      explanation: 'Dividing by zero fails at runtime.',
      whyOccurred: 'Denominator is literal zero.',
      suggestedSolution: 'Guard divisor before dividing.',
      source: 'ast',
    },
    {
      id: '2',
      title: 'Unused variable',
      category: 'StyleWarning',
      severity: 'warning',
      line: 2,
      problematicCode: 'temp = 10',
      explanation: 'Assigned value is never read.',
      whyOccurred: 'Leftover variable.',
      suggestedSolution: 'Remove unused assignment.',
      source: 'ast',
    },
  ];
  const counts = countBySeverity(bugs);
  assert.equal(counts.critical, 1);
  assert.equal(counts.warning, 1);
  assert.equal(counts.suggestion, 0);
});

test('clampScore and getQualityGrade behave predictably', () => {
  assert.equal(clampScore(115), 100);
  assert.equal(clampScore(-5), 0);
  assert.equal(clampScore(NaN), 0);
  assert.equal(getQualityGrade(88).label, 'Strong');
  assert.equal(getQualityGrade(65).label, 'Moderate');
  assert.equal(getQualityGrade(40).label, 'Needs Attention');
});

test('selectRecommendedExercises prioritizes user top error category', () => {
  const records: HistoryRecord[] = [
    {
      id: 1,
      language: 'python',
      title: 'Dict test',
      code: 'd["a"]',
      fixedCode: 'd.get("a")',
      bugs: [
        {
          id: 'b1',
          title: 'KeyError risk',
          category: 'KeyError',
          severity: 'critical',
          line: 1,
          problematicCode: 'd["a"]',
          explanation: 'Missing key throws KeyError',
          whyOccurred: 'Direct lookup',
          suggestedSolution: 'Use .get()',
          source: 'ai',
        },
      ],
      quality: {
        readability: 70,
        maintainability: 72,
        complexityScore: 80,
        cyclomaticComplexity: 2,
        potentialBugsCount: 1,
        unusedVariables: [],
        styleSuggestions: [],
        maintainabilitySuggestions: [],
        linesOfCode: 1,
        functionsCount: 0,
      },
      analysisSource: 'ai-and-ast',
      bugsCount: 1,
      fixedCount: 1,
      primaryErrorType: 'KeyError',
      verified: true,
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];
  const topErr = computeMostCommonError(records);
  assert.equal(topErr, 'KeyError');
  const exercises = selectRecommendedExercises(topErr);
  assert.equal(exercises.length, 3);
  assert.equal(exercises[0].targetErrorType, 'KeyError');
});
