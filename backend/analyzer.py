import ast
import builtins
import json
import sys
from typing import Any, Dict, List, Set


BUILTIN_NAMES: Set[str] = set(dir(builtins)) | {
    "__name__",
    "__file__",
    "__doc__",
    "__package__",
    "Ellipsis",
    "NotImplemented",
}


def get_source_line(lines: List[str], lineno: int) -> str:
    if 1 <= lineno <= len(lines):
        return lines[lineno - 1].rstrip("\r\n")
    return ""


class PythonBugVisitor(ast.NodeVisitor):
    def __init__(self, lines: List[str]) -> None:
        self.lines = lines
        self.bugs: List[Dict[str, Any]] = []
        self.scope_stack: List[Set[str]] = [set(BUILTIN_NAMES)]
        self.assigned_vars: List[Dict[str, int]] = []
        self.used_vars: Set[str] = set()
        self.functions_count = 0
        self.cyclomatic = 1
        self.loop_vars_with_len: Dict[str, str] = {}

    def add_bug(
        self,
        title: str,
        category: str,
        severity: str,
        line: int,
        explanation: str,
        why_occurred: str,
        suggested_solution: str,
        column: int = 1,
    ) -> None:
        self.bugs.append(
            {
                "id": f"ast-{len(self.bugs) + 1}-{line}",
                "title": title,
                "category": category,
                "severity": severity,
                "line": max(1, line),
                "column": column,
                "problematicCode": get_source_line(self.lines, line).strip(),
                "explanation": explanation,
                "whyOccurred": why_occurred,
                "suggestedSolution": suggested_solution,
                "source": "ast",
            }
        )

    def current_scope(self) -> Set[str]:
        return self.scope_stack[-1]

    def is_defined(self, name: str) -> bool:
        return any(name in scope for scope in reversed(self.scope_stack))

    def collect_target_names(self, target: ast.AST, record_unused: bool = True) -> None:
        if isinstance(target, ast.Name):
            self.current_scope().add(target.id)
            if record_unused and not target.id.startswith("_"):
                self.assigned_vars.append({target.id: target.lineno})
            if target.id in BUILTIN_NAMES and target.id not in {"id", "type"}:
                pass
            if target.id in {"list", "dict", "str", "int", "sum", "len", "max", "min", "set", "tuple"}:
                self.add_bug(
                    title=f"Shadowed built-in name '{target.id}'",
                    category="LogicError",
                    severity="warning",
                    line=target.lineno,
                    explanation=f"Assigning to '{target.id}' overwrites Python's built-in {target.id}() function in this scope.",
                    why_occurred=f"'{target.id}' is a standard Python built-in identifier.",
                    suggested_solution=f"Rename '{target.id}' to a more descriptive variable name like '{target.id}_value' or 'items'.",
                    column=getattr(target, "col_offset", 0) + 1,
                )
        elif isinstance(target, (ast.Tuple, ast.List)):
            for elt in target.elts:
                self.collect_target_names(elt, record_unused)
        elif isinstance(target, ast.Starred):
            self.collect_target_names(target.value, record_unused)

    def visit_Import(self, node: ast.Import) -> None:
        for alias in node.names:
            bound_name = (alias.asname or alias.name.split(".")[0])
            self.current_scope().add(bound_name)
        self.generic_visit(node)

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        for alias in node.names:
            if alias.name == "*":
                self.add_bug(
                    title="Wildcard import obscures namespace",
                    category="ImportError",
                    severity="suggestion",
                    line=node.lineno,
                    explanation="Using 'from module import *' pollutes the local namespace and can hide undefined names or overwrite existing functions.",
                    why_occurred="Wildcard imports bring all public symbols into scope implicitly.",
                    suggested_solution="Import only the specific functions or classes you need by name.",
                )
            else:
                bound_name = alias.asname or alias.name
                self.current_scope().add(bound_name)
        self.generic_visit(node)

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._handle_function(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._handle_function(node)

    def _handle_function(self, node: Any) -> None:
        self.functions_count += 1
        self.current_scope().add(node.name)

        # Check mutable default arguments
        for default in list(node.args.defaults) + [d for d in node.args.kw_defaults if d is not None]:
            if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                self.add_bug(
                    title="Mutable default argument",
                    category="LogicError",
                    severity="warning",
                    line=node.lineno,
                    explanation="Default list, dict, or set arguments are created once when the function is defined and shared across every call.",
                    why_occurred="Python evaluates default parameter values at function definition time, not on each function call.",
                    suggested_solution="Use 'None' as the default value and initialize a fresh container inside the function body (e.g., 'if items is None: items = []').",
                )

        fn_scope: Set[str] = set()
        for arg in node.args.posonlyargs + node.args.args + node.args.kwonlyargs:
            fn_scope.add(arg.arg)
        if node.args.vararg:
            fn_scope.add(node.args.vararg.arg)
        if node.args.kwarg:
            fn_scope.add(node.args.kwarg.arg)

        self.scope_stack.append(fn_scope)
        self._check_unreachable(node.body)
        for stmt in node.body:
            self.visit(stmt)
        self.scope_stack.pop()

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        self.current_scope().add(node.name)
        for base in node.bases:
            self.visit(base)
        self.scope_stack.append(set())
        for stmt in node.body:
            self.visit(stmt)
        self.scope_stack.pop()

    def _check_unreachable(self, stmts: List[ast.stmt]) -> None:
        terminated = False
        for stmt in stmts:
            if terminated:
                self.add_bug(
                    title="Unreachable code detected",
                    category="LogicError",
                    severity="warning",
                    line=stmt.lineno,
                    explanation="This statement appears after a return, raise, break, or continue in the same block and will never execute.",
                    why_occurred="Control flow exits the current block before reaching this line.",
                    suggested_solution="Remove the dead code or move it before the terminating statement.",
                )
                break
            if isinstance(stmt, (ast.Return, ast.Raise, ast.Break, ast.Continue)):
                terminated = True

    def visit_If(self, node: ast.If) -> None:
        self.cyclomatic += 1
        self._check_unreachable(node.body)
        self._check_unreachable(node.orelse)
        self.generic_visit(node)

    def visit_For(self, node: ast.For) -> None:
        self.cyclomatic += 1
        self.visit(node.iter)
        self.collect_target_names(node.target, record_unused=False)

        # Detect classic range(len(arr) + 1) or arr[i + 1] inside range(len(arr))
        if (
            isinstance(node.target, ast.Name)
            and isinstance(node.iter, ast.Call)
            and isinstance(node.iter.func, ast.Name)
            and node.iter.func.id == "range"
            and len(node.iter.args) == 1
        ):
            arg0 = node.iter.args[0]
            if (
                isinstance(arg0, ast.BinOp)
                and isinstance(arg0.op, ast.Add)
                and isinstance(arg0.left, ast.Call)
                and isinstance(arg0.left.func, ast.Name)
                and arg0.left.func.id == "len"
            ):
                self.add_bug(
                    title="Off-by-one range(len(...) + 1) loop bound",
                    category="IndexError",
                    severity="critical",
                    line=node.lineno,
                    explanation="Looping up to len(items) + 1 produces an index equal to len(items) on the final iteration, which is out of bounds.",
                    why_occurred="Python lists are 0-indexed, so valid indices end at len(items) - 1.",
                    suggested_solution="Use 'range(len(items))' or iterate directly with 'for item in items:'.",
                )
            elif (
                isinstance(arg0, ast.Call)
                and isinstance(arg0.func, ast.Name)
                and arg0.func.id == "len"
                and arg0.args
                and isinstance(arg0.args[0], ast.Name)
            ):
                self.loop_vars_with_len[node.target.id] = arg0.args[0].id

        self._check_unreachable(node.body)
        for stmt in node.body:
            self.visit(stmt)
        for stmt in node.orelse:
            self.visit(stmt)

        if isinstance(node.target, ast.Name) and node.target.id in self.loop_vars_with_len:
            self.loop_vars_with_len.pop(node.target.id, None)

    def visit_While(self, node: ast.While) -> None:
        self.cyclomatic += 1
        self._check_unreachable(node.body)
        self.generic_visit(node)

    def visit_ExceptHandler(self, node: ast.ExceptHandler) -> None:
        self.cyclomatic += 1
        if node.type is None:
            self.add_bug(
                title="Bare 'except:' catches system exits",
                category="LogicError",
                severity="warning",
                line=node.lineno,
                explanation="A bare 'except:' clause catches KeyboardInterrupt, SystemExit, and unrelated bugs alongside expected errors.",
                why_occurred="No specific exception class was listed after 'except'.",
                suggested_solution="Catch a specific exception such as 'except ValueError as err:' or 'except Exception as err:'.",
            )
        if node.name:
            self.current_scope().add(node.name)
        self.generic_visit(node)

    def visit_Assign(self, node: ast.Assign) -> None:
        self.visit(node.value)
        for target in node.targets:
            self.collect_target_names(target)
            if isinstance(target, ast.Subscript) or isinstance(target, ast.Attribute):
                self.visit(target)

    def visit_AnnAssign(self, node: ast.AnnAssign) -> None:
        if node.value:
            self.visit(node.value)
        self.collect_target_names(node.target)

    def visit_AugAssign(self, node: ast.AugAssign) -> None:
        if isinstance(node.target, ast.Name) and not self.is_defined(node.target.id):
            self.add_bug(
                title=f"Undefined variable '{node.target.id}' in augmented assignment",
                category="NameError",
                severity="critical",
                line=node.lineno,
                explanation=f"'{node.target.id}' is modified with an operator like '+=' before it has been assigned an initial value.",
                why_occurred=f"Python tries to read '{node.target.id}' before updating it.",
                suggested_solution=f"Initialize '{node.target.id} = 0' (or an empty collection) before modifying it.",
            )
        self.visit(node.value)
        self.collect_target_names(node.target, record_unused=False)

    def visit_With(self, node: ast.With) -> None:
        for item in node.items:
            self.visit(item.context_expr)
            if item.optional_vars:
                self.collect_target_names(item.optional_vars, record_unused=False)
        for stmt in node.body:
            self.visit(stmt)

    def visit_ListComp(self, node: ast.ListComp) -> None:
        self._visit_comp(node.generators, [node.elt])

    def visit_SetComp(self, node: ast.SetComp) -> None:
        self._visit_comp(node.generators, [node.elt])

    def visit_GeneratorExp(self, node: ast.GeneratorExp) -> None:
        self._visit_comp(node.generators, [node.elt])

    def visit_DictComp(self, node: ast.DictComp) -> None:
        self._visit_comp(node.generators, [node.key, node.value])

    def _visit_comp(self, generators: List[ast.comprehension], elts: List[ast.AST]) -> None:
        self.scope_stack.append(set())
        for gen in generators:
            self.visit(gen.iter)
            self.collect_target_names(gen.target, record_unused=False)
            for cond in gen.ifs:
                self.visit(cond)
        for elt in elts:
            self.visit(elt)
        self.scope_stack.pop()

    def visit_BinOp(self, node: ast.BinOp) -> None:
        # Check literal division by zero
        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
            if isinstance(node.right, ast.Constant) and node.right.value == 0:
                self.add_bug(
                    title="Division by zero",
                    category="ZeroDivisionError",
                    severity="critical",
                    line=node.lineno,
                    explanation="Dividing or taking modulo by literal 0 always raises ZeroDivisionError at runtime.",
                    why_occurred="The denominator evaluates to 0.",
                    suggested_solution="Ensure the divisor is non-zero or guard the division with 'if divisor != 0:'.",
                )
        # Check string + number concatenation
        if isinstance(node.op, ast.Add):
            left_const = isinstance(node.left, ast.Constant)
            right_const = isinstance(node.right, ast.Constant)
            if left_const and right_const:
                lv = node.left.value
                rv = node.right.value
                if (isinstance(lv, str) and isinstance(rv, (int, float))) or (
                    isinstance(rv, str) and isinstance(lv, (int, float))
                ):
                    self.add_bug(
                        title="Incompatible string and number addition",
                        category="TypeError",
                        severity="critical",
                        line=node.lineno,
                        explanation="Python cannot concatenate a string and a number directly with '+'.",
                        why_occurred="One operand is a str while the other is an int/float.",
                        suggested_solution="Convert the number with str(...) or use an f-string like f'{text}{num}'.",
                    )
        self.generic_visit(node)

    def visit_Subscript(self, node: ast.Subscript) -> None:
        if isinstance(node.value, ast.Name) and isinstance(node.slice, ast.BinOp):
            if (
                isinstance(node.slice.op, ast.Add)
                and isinstance(node.slice.left, ast.Name)
                and node.slice.left.id in self.loop_vars_with_len
                and self.loop_vars_with_len[node.slice.left.id] == node.value.id
            ):
                self.add_bug(
                    title="Index lookahead exceeds list bounds",
                    category="IndexError",
                    severity="critical",
                    line=node.lineno,
                    explanation=f"Accessing '{node.value.id}[{node.slice.left.id} + 1]' inside 'range(len({node.value.id}))' goes out of bounds on the last element.",
                    why_occurred="At the final iteration, index + 1 equals len(list).",
                    suggested_solution=f"Loop up to 'range(len({node.value.id}) - 1)' when accessing adjacent pairs.",
                )
        self.generic_visit(node)

    def visit_Compare(self, node: ast.Compare) -> None:
        for op, comparator in zip(node.ops, node.comparators):
            if isinstance(op, (ast.Eq, ast.NotEq)) and isinstance(comparator, ast.Constant) and comparator.value is None:
                self.add_bug(
                    title="Use 'is None' instead of '== None'",
                    category="StyleWarning",
                    severity="suggestion",
                    line=node.lineno,
                    explanation="PEP 8 recommends identity checks ('is None' / 'is not None') when comparing with None.",
                    why_occurred="Using '==' invokes custom __eq__ methods and is less idiomatic.",
                    suggested_solution="Replace '== None' with 'is None' (or '!= None' with 'is not None').",
                )
        self.generic_visit(node)

    def visit_Attribute(self, node: ast.Attribute) -> None:
        if node.attr == "push" and isinstance(node.value, ast.Name):
            self.add_bug(
                title="Python lists use '.append()', not '.push()'",
                category="AttributeError",
                severity="critical",
                line=node.lineno,
                explanation="Python list objects do not have a .push() method (that is JavaScript syntax).",
                why_occurred="Calling .push() on a Python list raises AttributeError at runtime.",
                suggested_solution="Replace '.push(...)' with '.append(...)'.",
            )
        self.generic_visit(node)

    def visit_Name(self, node: ast.Name) -> None:
        if isinstance(node.ctx, ast.Load):
            self.used_vars.add(node.id)
            if not self.is_defined(node.id):
                self.add_bug(
                    title=f"Undefined name '{node.id}'",
                    category="NameError",
                    severity="critical",
                    line=node.lineno,
                    explanation=f"The variable or function '{node.id}' is referenced before it is defined or imported.",
                    why_occurred=f"No assignment, parameter, import, or built-in named '{node.id}' exists in this scope.",
                    suggested_solution=f"Define '{node.id}' before using it, or check for a spelling typo.",
                    column=node.col_offset + 1,
                )


def analyze_python(code: str) -> Dict[str, Any]:
    lines = code.splitlines()
    loc = sum(1 for line in lines if line.strip() and not line.strip().startswith("#"))

    try:
        tree = ast.parse(code)
    except IndentationError as err:
        lineno = err.lineno or 1
        return {
            "syntaxValid": False,
            "bugs": [
                {
                    "id": f"ast-indent-{lineno}",
                    "title": "IndentationError: Unexpected or inconsistent indentation",
                    "category": "IndentationError",
                    "severity": "critical",
                    "line": lineno,
                    "column": err.offset or 1,
                    "problematicCode": get_source_line(lines, lineno).strip(),
                    "explanation": f"Python requires consistent indentation inside blocks. {err.msg}.",
                    "whyOccurred": "Spaces or tabs on this line do not match the surrounding code block.",
                    "suggestedSolution": "Align this line with 4 spaces per indentation level and avoid mixing tabs and spaces.",
                    "source": "ast",
                }
            ],
            "quality": {
                "readability": 42,
                "maintainability": 40,
                "complexityScore": 65,
                "cyclomaticComplexity": 1,
                "potentialBugsCount": 1,
                "unusedVariables": [],
                "styleSuggestions": ["Fix indentation errors so the Python AST parser can inspect the full file."],
                "maintainabilitySuggestions": ["Configure your editor to insert 4 spaces per Tab."],
                "linesOfCode": loc,
                "functionsCount": 0,
            },
        }
    except SyntaxError as err:
        lineno = err.lineno or 1
        return {
            "syntaxValid": False,
            "bugs": [
                {
                    "id": f"ast-syntax-{lineno}",
                    "title": f"SyntaxError: {err.msg}",
                    "category": "SyntaxError",
                    "severity": "critical",
                    "line": lineno,
                    "column": err.offset or 1,
                    "problematicCode": get_source_line(lines, lineno).strip(),
                    "explanation": f"Python cannot parse line {lineno} because of invalid syntax ({err.msg}).",
                    "whyOccurred": "A missing colon ':', unmatched parenthesis/quote, or invalid keyword placement broke the grammar.",
                    "suggestedSolution": "Check line " + str(lineno) + " (and the line right above it) for missing colons, quotes, or brackets.",
                    "source": "ast",
                }
            ],
            "quality": {
                "readability": 45,
                "maintainability": 42,
                "complexityScore": 65,
                "cyclomaticComplexity": 1,
                "potentialBugsCount": 1,
                "unusedVariables": [],
                "styleSuggestions": ["Resolve the syntax error before running style and complexity checks."],
                "maintainabilitySuggestions": ["Break complex expressions into smaller readable statements."],
                "linesOfCode": loc,
                "functionsCount": 0,
            },
        }

    visitor = PythonBugVisitor(lines)
    visitor.visit(tree)

    unused_vars: List[str] = []
    seen_unused: Set[str] = set()
    for entry in visitor.assigned_vars:
        for var_name, line_no in entry.items():
            if var_name not in visitor.used_vars and var_name not in seen_unused:
                seen_unused.add(var_name)
                unused_vars.append(var_name)
                visitor.add_bug(
                    title=f"Unused variable '{var_name}'",
                    category="StyleWarning",
                    severity="suggestion",
                    line=line_no,
                    explanation=f"'{var_name}' is assigned a value on line {line_no} but never read anywhere in the program.",
                    why_occurred="Leftover variables often indicate dead logic or a typo in a later expression.",
                    suggested_solution=f"Remove '{var_name}' or verify you didn't mean to use it later.",
                )

    style_suggestions: List[str] = []
    maint_suggestions: List[str] = []

    long_lines = [idx + 1 for idx, l in enumerate(lines) if len(l) > 100]
    if long_lines:
        style_suggestions.append(f"Wrap long lines exceeding 100 characters (lines {', '.join(map(str, long_lines[:3]))}).")
    if unused_vars:
        style_suggestions.append(f"Remove unused variable(s): {', '.join(unused_vars[:4])}.")
    if visitor.functions_count > 0 and '"""' not in code and "'''" not in code:
        style_suggestions.append("Add brief docstrings to functions describing inputs and return values.")
    if not style_suggestions:
        style_suggestions.append("Clean formatting and consistent naming conventions detected.")

    if visitor.cyclomatic > 6:
        maint_suggestions.append("Extract deeply nested branches into smaller helper functions to lower cyclomatic complexity.")
    else:
        maint_suggestions.append("Keep functions focused on single responsibilities and validate edge-case inputs early.")

    critical_count = sum(1 for b in visitor.bugs if b["severity"] == "critical")
    warning_count = sum(1 for b in visitor.bugs if b["severity"] == "warning")

    readability = max(35, min(98, 92 - (critical_count * 14) - (warning_count * 7) - (len(long_lines) * 3) - (len(unused_vars) * 4)))
    maintainability = max(38, min(97, 90 - (critical_count * 12) - (warning_count * 8) - max(0, visitor.cyclomatic - 4) * 3))
    complexity_score = max(30, min(98, 95 - max(0, visitor.cyclomatic - 2) * 6))

    return {
        "syntaxValid": True,
        "bugs": visitor.bugs,
        "quality": {
            "readability": readability,
            "maintainability": maintainability,
            "complexityScore": complexity_score,
            "cyclomaticComplexity": visitor.cyclomatic,
            "potentialBugsCount": critical_count + warning_count,
            "unusedVariables": unused_vars,
            "styleSuggestions": style_suggestions,
            "maintainabilitySuggestions": maint_suggestions,
            "linesOfCode": loc,
            "functionsCount": visitor.functions_count,
        },
    }


def main() -> None:
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw)
        code = payload.get("code", "")
    except Exception as exc:
        print(json.dumps({"error": f"Invalid analyzer input: {exc}"}))
        sys.exit(1)

    result = analyze_python(code)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
