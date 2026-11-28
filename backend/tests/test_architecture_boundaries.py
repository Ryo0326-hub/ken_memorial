"""Enforce the module-level data boundary; this is an architecture test, not a security sandbox."""

import ast
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"
SESSION_OPERATIONS = {"add", "add_all", "execute", "scalar", "scalars", "query", "get", "delete", "flush", "refresh", "merge", "connection", "get_bind"}
TRANSACTIONS = {"commit", "rollback", "begin", "begin_nested"}
SESSION_NAMES = {"db", "session", "stream_db", "_db", "_session"}


def imports(node):
    """Yield fully qualified imported names (including relative import components)."""
    if isinstance(node, ast.Import):
        yield from (name.name for name in node.names)
    elif isinstance(node, ast.ImportFrom):
        module = node.module or ""
        for name in node.names:
            yield f"{module}.{name.name}".strip(".")


def starts_with(name, prefixes):
    return any(name == prefix or name.startswith(prefix + ".") for prefix in prefixes)


def python_modules(root):
    """Find current and future nested feature modules."""
    return sorted(root.rglob("*.py"))


def receiver_name(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return node.attr
    return None


def annotated_names(tree, kinds):
    """Find arguments and declared variables by type, not spelling."""
    names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.arg) and node.annotation:
            name, annotation = node.arg, node.annotation
        elif isinstance(node, ast.AnnAssign):
            name, annotation = receiver_name(node.target), node.annotation
        else:
            continue
        if name and any(
            receiver_name(part) in kinds
            or (isinstance(part, ast.Constant) and isinstance(part.value, str) and part.value in kinds)
            for part in ast.walk(annotation)
        ):
            names.add(name)
    return names


def session_names(tree):
    names = SESSION_NAMES | annotated_names(tree, {"Session", "DatabaseSession"})
    # Track ordinary assignments of injected handles to another variable or attribute.
    while True:
        aliases = {
            receiver_name(target)
            for node in ast.walk(tree)
            if isinstance(node, ast.Assign) and receiver_name(node.value) in names
            for target in node.targets
            if receiver_name(target) is not None
        }
        if aliases <= names:
            return names
        names |= aliases


def violations(path, layer):
    problems = []
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    sessions = session_names(tree)
    responses = {"response"} | annotated_names(tree, {"Response", "JSONResponse", "StreamingResponse", "RedirectResponse"})
    for node in ast.walk(tree):
        for name in imports(node):
            forbidden = {
                "route": ("sqlalchemy", "app.models", "app.repositories", "app.db", "models", "repositories", "db"),
                "service": ("fastapi", "openai", "app.api", "app.db", "app.integrations", "api", "db", "integrations"),
                "repository": ("fastapi", "app.api", "app.services", "services", "api"),
                "script": ("sqlalchemy", "app.models", "app.repositories"),
            }[layer]
            if starts_with(name, forbidden) or (layer == "service" and starts_with(name, ("sqlalchemy",)) and name != "sqlalchemy.orm.Session"):
                problems.append(f"{path.name}:{node.lineno}: forbidden import {name}")
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            method = node.func.attr
            if layer in {"route", "service", "script"} and method in SESSION_OPERATIONS and (
                receiver_name(node.func.value) in sessions
                or (layer == "route" and method in {"execute", "scalar", "scalars", "query", "add_all", "flush", "refresh", "merge", "get_bind"})
            ):
                problems.append(f"{path.name}:{node.lineno}: direct session.{method}()")
            if layer in {"route", "repository", "script"} and method in TRANSACTIONS:
                problems.append(f"{path.name}:{node.lineno}: transaction.{method}() outside a service")
        if layer == "route" and isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            if any(
                isinstance(target, ast.Attribute)
                and not (receiver_name(target.value) in responses and target.attr in {"status_code", "headers"})
                for target in targets
            ):
                problems.append(f"{path.name}:{node.lineno}: attribute mutation in a route")
    return problems


def assert_boundary(paths, layer):
    problems = [problem for path in paths for problem in violations(path, layer)]
    assert not problems, "\n".join(problems)


def test_routes_delegate_persistence_and_transactions():
    assert_boundary(python_modules(APP / "api" / "routes"), "route")


def test_services_only_own_domain_rules_and_transaction_control():
    assert_boundary(python_modules(APP / "services"), "service")


def test_repositories_never_commit_or_depend_on_services():
    repositories = python_modules(APP / "repositories")
    assert repositories, "Expected explicit repository modules"
    assert_boundary(repositories, "repository")


def test_import_script_delegates_persistence():
    assert_boundary(python_modules(APP.parent / "scripts"), "script")


def test_boundary_detects_annotated_sessions_and_relative_imports(tmp_path):
    module = tmp_path / "adapter.py"
    module.write_text(
        "def handler(database: DatabaseSession):\n"
        "    database.add(record)\n",
        encoding="utf-8",
    )
    assert any("session.add" in issue for issue in violations(module, "route"))
    module.write_text("from ..db import get_db\n", encoding="utf-8")
    assert any("forbidden import" in issue for issue in violations(module, "service"))


def test_boundary_walks_nested_modules(tmp_path):
    import pytest

    nested = tmp_path / "feature"
    nested.mkdir()
    (nested / "handler.py").write_text("def handler(db):\n    db.commit()\n", encoding="utf-8")
    # Test discovery itself, not just the individual parser.
    with pytest.raises(AssertionError, match=r"commit\(\)"):
        assert_boundary(python_modules(tmp_path), "route")
    with pytest.raises(AssertionError, match=r"commit\(\)"):
        assert_boundary(python_modules(tmp_path), "repository")


def test_boundary_allows_http_response_status_assignment(tmp_path):
    module = tmp_path / "adapter.py"
    module.write_text("def handler(response: Response):\n    response.status_code = 204\n", encoding="utf-8")
    assert violations(module, "route") == []
