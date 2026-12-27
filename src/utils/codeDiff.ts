export type DiffRowType = 'unchanged' | 'added' | 'removed' | 'modified';

export interface SideBySideDiffRow {
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string;
  rightText: string;
  type: DiffRowType;
}

export interface DiffSummary {
  rows: SideBySideDiffRow[];
  addedCount: number;
  removedCount: number;
  modifiedLineNumbers: number[];
}

/**
 * Computes a deterministic line-by-line side-by-side diff using Longest Common Subsequence (LCS).
 */
export function computeSideBySideDiff(originalCode: string, fixedCode: string): DiffSummary {
  const leftLines = originalCode.replace(/\r\n/g, '\n').split('\n');
  const rightLines = fixedCode.replace(/\r\n/g, '\n').split('\n');

  const n = leftLines.length;
  const m = rightLines.length;

  // Build DP table for LCS
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (leftLines[i] === rightLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Reconstruct raw operations
  type Op = { kind: 'equal' | 'remove' | 'add'; leftIdx?: number; rightIdx?: number };
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (leftLines[i] === rightLines[j]) {
      ops.push({ kind: 'equal', leftIdx: i, rightIdx: j });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'remove', leftIdx: i });
      i++;
    } else {
      ops.push({ kind: 'add', rightIdx: j });
      j++;
    }
  }
  while (i < n) {
    ops.push({ kind: 'remove', leftIdx: i++ });
  }
  while (j < m) {
    ops.push({ kind: 'add', rightIdx: j++ });
  }

  // Pair contiguous removes + adds into modified rows side-by-side
  const rows: SideBySideDiffRow[] = [];
  let addedCount = 0;
  let removedCount = 0;
  const modifiedLineNumbers: number[] = [];

  let idx = 0;
  while (idx < ops.length) {
    const current = ops[idx];
    if (current.kind === 'equal') {
      const lNum = (current.leftIdx ?? 0) + 1;
      const rNum = (current.rightIdx ?? 0) + 1;
      rows.push({
        leftLineNumber: lNum,
        rightLineNumber: rNum,
        leftText: leftLines[current.leftIdx!],
        rightText: rightLines[current.rightIdx!],
        type: 'unchanged',
      });
      idx++;
      continue;
    }

    const removes: number[] = [];
    const adds: number[] = [];
    while (idx < ops.length && ops[idx].kind !== 'equal') {
      if (ops[idx].kind === 'remove' && ops[idx].leftIdx !== undefined) {
        removes.push(ops[idx].leftIdx!);
      } else if (ops[idx].kind === 'add' && ops[idx].rightIdx !== undefined) {
        adds.push(ops[idx].rightIdx!);
      }
      idx++;
    }

    const maxPair = Math.max(removes.length, adds.length);
    for (let k = 0; k < maxPair; k++) {
      const lIdx = removes[k];
      const rIdx = adds[k];
      if (lIdx !== undefined && rIdx !== undefined) {
        rows.push({
          leftLineNumber: lIdx + 1,
          rightLineNumber: rIdx + 1,
          leftText: leftLines[lIdx],
          rightText: rightLines[rIdx],
          type: 'modified',
        });
        removedCount++;
        addedCount++;
        modifiedLineNumbers.push(rIdx + 1);
      } else if (lIdx !== undefined) {
        rows.push({
          leftLineNumber: lIdx + 1,
          rightLineNumber: null,
          leftText: leftLines[lIdx],
          rightText: '',
          type: 'removed',
        });
        removedCount++;
      } else if (rIdx !== undefined) {
        rows.push({
          leftLineNumber: null,
          rightLineNumber: rIdx + 1,
          leftText: '',
          rightText: rightLines[rIdx],
          type: 'added',
        });
        addedCount++;
        modifiedLineNumbers.push(rIdx + 1);
      }
    }
  }

  return {
    rows,
    addedCount,
    removedCount,
    modifiedLineNumbers,
  };
}
