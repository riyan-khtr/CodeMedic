import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import type { SandboxRunResult, SupportedLanguage } from '../src/shared/types.ts';

const MAX_OUTPUT_CHARS = 16000;
const PYTHON_TIMEOUT_MS = 3000;
const JS_TIMEOUT_MS = 1500;

function truncateOutput(str: string): string {
  if (str.length <= MAX_OUTPUT_CHARS) return str;
  return str.slice(0, MAX_OUTPUT_CHARS) + '\n... [output truncated at 16KB]';
}

function parsePythonErrorInfo(stderr: string): { errorType?: string; errorLine?: number } {
  const typeMatch = stderr.match(/([A-Za-z]+Error|SyntaxError|IndentationError|Exception):/);
  const lineMatch = stderr.match(/line\s+(\d+)/g);
  let errorLine: number | undefined;
  if (lineMatch && lineMatch.length > 0) {
    const last = lineMatch[lineMatch.length - 1];
    const num = Number.parseInt(last.replace('line', '').trim(), 10);
    if (Number.isFinite(num)) errorLine = num;
  }
  return {
    errorType: typeMatch?.[1],
    errorLine,
  };
}

/**
 * Runs Python AST + static analyzer without executing user code.
 */
export async function runPythonStaticAnalyzer(code: string): Promise<any> {
  const analyzerPath = path.resolve(process.cwd(), 'backend', 'analyzer.py');
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', analyzerPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 3000,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => reject(err));
    child.on('close', (exitCode) => {
      if (exitCode !== 0 && !stdout.trim()) {
        reject(new Error(stderr || `Analyzer exited with code ${exitCode}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error(`Failed to parse Python AST output: ${(err as Error).message}`));
      }
    });

    child.stdin.write(JSON.stringify({ code }));
    child.stdin.end();
  });
}

/**
 * Executes user code in an isolated sandbox with CPU, memory, filesystem, and network restrictions.
 */
export async function runInSandbox(code: string, language: SupportedLanguage): Promise<SandboxRunResult> {
  if (language === 'python') {
    return runPythonSandbox(code);
  }
  if (language === 'javascript' || language === 'typescript') {
    return runJavaScriptSandbox(code, language);
  }
  return {
    success: false,
    stdout: '',
    stderr: `Isolated execution sandbox in this web container currently supports Python and JavaScript/TypeScript. AI & static analysis are still active for ${language.toUpperCase()}.`,
    exitCode: null,
    executionTimeMs: 0,
    timedOut: false,
    sandboxSupported: false,
  };
}

async function runPythonSandbox(code: string): Promise<SandboxRunResult> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codemedic-sbx-'));
  const userCodePath = path.join(tmpDir, 'user_code.py');
  const runnerPath = path.join(tmpDir, 'runner.py');

  // Security wrapper enforcing resource limits, disabling network/subprocess/file writes
  const runnerScript = `
import builtins
import resource
import sys

# Enforce strict CPU (2s), memory (128MB), and zero file write size limits
try:
    resource.setrlimit(resource.RLIMIT_CPU, (2, 2))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    resource.setrlimit(resource.RLIMIT_AS, (128 * 1024 * 1024, 128 * 1024 * 1024))
except Exception:
    pass

BLOCKED_MODULES = {
    "socket", "urllib", "http", "ftplib", "smtplib", "poplib", "imaplib",
    "subprocess", "shutil", "ctypes", "multiprocessing", "threading",
    "pty", "fcntl", "webbrowser", "ssl", "asyncio"
}

with builtins.open(${JSON.stringify(userCodePath)}, "r", encoding="utf-8") as f:
    src = f.read()

_real_import = builtins.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = name.split(".")[0]
    if root in BLOCKED_MODULES:
        raise ImportError(f"Module '{name}' is blocked inside the CodeMedic isolated sandbox.")
    mod = _real_import(name, globals, locals, fromlist, level)
    if root == "os":
        for attr in ("system", "popen", "fork", "spawnl", "spawnv", "execv", "execl", "remove", "unlink", "rmdir"):
            if hasattr(mod, attr):
                setattr(mod, attr, lambda *a, **kw: (_ for _ in ()).throw(PermissionError("Restricted os operation in sandbox")))
    return mod

builtins.__import__ = _safe_import

def _blocked_open(*args, **kwargs):
    raise PermissionError("Filesystem access is disabled inside the CodeMedic isolated sandbox.")

builtins.open = _blocked_open
builtins.input = lambda prompt="": ""

namespace = {"__name__": "__main__"}
compiled = compile(src, "user_code.py", "exec")
exec(compiled, namespace)
`;

  try {
    fs.writeFileSync(userCodePath, code, 'utf8');
    fs.writeFileSync(runnerPath, runnerScript, 'utf8');

    const startTime = Date.now();
    return await new Promise<SandboxRunResult>((resolve) => {
      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const child = spawn('python3', ['-I', '-B', runnerPath], {
        cwd: tmpDir,
        env: { PATH: process.env.PATH || '/usr/bin:/bin', PYTHONIOENCODING: 'utf-8' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, PYTHON_TIMEOUT_MS);

      child.stdout.on('data', (chunk) => {
        if (stdout.length < MAX_OUTPUT_CHARS) {
          stdout += chunk.toString('utf8');
        }
      });

      child.stderr.on('data', (chunk) => {
        if (stderr.length < MAX_OUTPUT_CHARS) {
          stderr += chunk.toString('utf8');
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          success: false,
          stdout: truncateOutput(stdout),
          stderr: truncateOutput(err.message),
          exitCode: 1,
          executionTimeMs: Date.now() - startTime,
          timedOut: false,
          sandboxSupported: true,
        });
      });

      child.on('close', (exitCode) => {
        clearTimeout(timer);
        const elapsed = Date.now() - startTime;
        const sanitizedStderr = stderr.replace(
          /\s*File ".*runner\.py", line \d+, in <module>\r?\n\s*exec\(compiled, namespace\)\r?\n?/g,
          '\n'
        );
        const cleanStderr = truncateOutput(
          timedOut ? `${sanitizedStderr}\nExecution timed out after ${PYTHON_TIMEOUT_MS}ms.` : sanitizedStderr
        ).trim();
        const errInfo = parsePythonErrorInfo(cleanStderr);
        resolve({
          success: exitCode === 0 && !timedOut,
          stdout: truncateOutput(stdout),
          stderr: cleanStderr,
          exitCode,
          executionTimeMs: elapsed,
          timedOut,
          sandboxSupported: true,
          ...errInfo,
        });
      });
    });
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures
    }
  }
}

async function runJavaScriptSandbox(code: string, language: SupportedLanguage): Promise<SandboxRunResult> {
  const startTime = Date.now();
  const logs: string[] = [];
  const errors: string[] = [];

  let executableCode = code;
  if (language === 'typescript') {
    // Strip basic TypeScript type annotations via esbuild if available
    try {
      const esbuild = await import('esbuild');
      const transformed = await esbuild.transform(code, { loader: 'ts', target: 'es2022' });
      executableCode = transformed.code;
    } catch (err) {
      return {
        success: false,
        stdout: '',
        stderr: `TypeScript syntax error: ${(err as Error).message}`,
        exitCode: 1,
        executionTimeMs: Date.now() - startTime,
        timedOut: false,
        sandboxSupported: true,
        errorType: 'SyntaxError',
      };
    }
  }

  const sandboxConsole = {
    log: (...args: unknown[]) => logs.push(args.map((a) => formatValue(a)).join(' ')),
    info: (...args: unknown[]) => logs.push(args.map((a) => formatValue(a)).join(' ')),
    warn: (...args: unknown[]) => logs.push('[warn] ' + args.map((a) => formatValue(a)).join(' ')),
    error: (...args: unknown[]) => errors.push(args.map((a) => formatValue(a)).join(' ')),
  };

  const context = vm.createContext({
    console: sandboxConsole,
    Math,
    JSON,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Map,
    Set,
    Error,
    TypeError,
    RangeError,
    SyntaxError,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
  });

  try {
    vm.runInContext(executableCode, context, {
      timeout: JS_TIMEOUT_MS,
      filename: 'user_code.js',
    });
    return {
      success: errors.length === 0,
      stdout: truncateOutput(logs.join('\n')),
      stderr: truncateOutput(errors.join('\n')),
      exitCode: errors.length === 0 ? 0 : 1,
      executionTimeMs: Date.now() - startTime,
      timedOut: false,
      sandboxSupported: true,
    };
  } catch (err) {
    const errorObj = err as Error;
    const timedOut = /timed out/i.test(errorObj.message);
    return {
      success: false,
      stdout: truncateOutput(logs.join('\n')),
      stderr: truncateOutput(`${errorObj.name}: ${errorObj.message}`),
      exitCode: 1,
      executionTimeMs: Date.now() - startTime,
      timedOut,
      sandboxSupported: true,
      errorType: errorObj.name || 'RuntimeError',
    };
  }
}

function formatValue(val: unknown): string {
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}
