import type {
  BugReportItem,
  BugSeverity,
  HistoryRecord,
  RecommendedExercise,
} from '../shared/types';

export function countBySeverity(bugs: BugReportItem[]): Record<BugSeverity, number> {
  const counts: Record<BugSeverity, number> = {
    critical: 0,
    warning: 0,
    suggestion: 0,
  };
  for (const bug of bugs) {
    counts[bug.severity] = (counts[bug.severity] ?? 0) + 1;
  }
  return counts;
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getQualityGrade(score: number): { label: string; tone: 'good' | 'fair' | 'poor' } {
  if (score >= 82) return { label: 'Strong', tone: 'good' };
  if (score >= 60) return { label: 'Moderate', tone: 'fair' };
  return { label: 'Needs Attention', tone: 'poor' };
}

export function computeMostCommonError(records: HistoryRecord[]): string {
  const counts = new Map<string, number>();
  for (const rec of records) {
    for (const bug of rec.bugs) {
      const cat = bug.category || 'LogicError';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return 'None yet';
  let topCat = 'None yet';
  let maxCount = 0;
  for (const [cat, count] of counts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      topCat = cat;
    }
  }
  return topCat;
}

const EXERCISE_BANK: RecommendedExercise[] = [
  {
    id: 'ex-zerodiv',
    title: 'Guard Against Empty Inputs in Aggregations',
    targetErrorType: 'ZeroDivisionError',
    difficulty: 'Beginner',
    language: 'python',
    description: 'Practice handling empty collections before dividing by len(items) so reporting helpers never crash.',
    starterCode: `def calculate_average(scores):
    total = 0
    for s in scores:
        total += s
    return total / len(scores)

print(calculate_average([88, 92, 79]))
print(calculate_average([]))`,
  },
  {
    id: 'ex-keyerror',
    title: 'Safe Dictionary Lookups with Defaults',
    targetErrorType: 'KeyError',
    difficulty: 'Beginner',
    language: 'python',
    description: 'Replace direct bracket access on optional API payload keys with .get() or explicit validation.',
    starterCode: `def format_user_badge(profile):
    username = profile["username"]
    plan = profile["subscription"]["tier"]
    return f"{username} ({plan})"

print(format_user_badge({"username": "aria"}))`,
  },
  {
    id: 'ex-indexerror',
    title: 'Fix Off-by-One Loop Boundaries',
    targetErrorType: 'IndexError',
    difficulty: 'Beginner',
    language: 'python',
    description: 'Spot and repair classic range(len(items) + 1) off-by-one indexing bugs in sequence traversal.',
    starterCode: `def find_adjacent_pairs(nums):
    pairs = []
    for i in range(len(nums)):
        pairs.append((nums[i], nums[i + 1]))
    return pairs

print(find_adjacent_pairs([10, 20, 30, 40]))`,
  },
  {
    id: 'ex-mutable-default',
    title: 'Eliminate Shared Mutable Default Arguments',
    targetErrorType: 'LogicError',
    difficulty: 'Intermediate',
    language: 'python',
    description: 'Understand why def add_tag(tags=[]) leaks state across calls and fix it with None sentinel.',
    starterCode: `def append_audit_event(event, log=[]):
    log.append(event)
    return log

first = append_audit_event("login")
second = append_audit_event("export")
print(first)
print(second)`,
  },
  {
    id: 'ex-typeerror-js',
    title: 'Validate Nullish Values Before Method Calls',
    targetErrorType: 'TypeError',
    difficulty: 'Beginner',
    language: 'javascript',
    description: 'Prevent runtime TypeError exceptions when transforming optional strings or arrays in JavaScript.',
    starterCode: `function normalizeTags(input) {
  return input.map((tag) => tag.trim().toLowerCase());
}

console.log(normalizeTags([" Python ", "AST"]));
console.log(normalizeTags(null));`,
  },
];

export function selectRecommendedExercises(mostCommonError: string): RecommendedExercise[] {
  const prioritized = EXERCISE_BANK.filter(
    (ex) => ex.targetErrorType.toLowerCase() === mostCommonError.toLowerCase()
  );
  const others = EXERCISE_BANK.filter(
    (ex) => ex.targetErrorType.toLowerCase() !== mostCommonError.toLowerCase()
  );
  return [...prioritized, ...others].slice(0, 3);
}
