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


def session_receiver(node):
    return ((isinstance(node, ast.Name) and node.id in SESSION_NAMES)
            or (isinstance(node, ast.Attribute) and node.attr in SESSION_NAMES))


def violations(path, layer):
    problems = []
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"), filename=str(path))):
        for name in imports(node):
            forbidden = {
                "route": ("sqlalchemy", "app.models", "app.repositories", "app.db", "models", "repositories", "db"),
                "service": ("fastapi", "app.api", "app.db", "api"),
                "repository": ("fastapi", "app.api", "app.services", "services", "api"),
                "script": ("sqlalchemy", "app.models", "app.repositories"),
            }[layer]
            if starts_with(name, forbidden) or (layer == "service" and starts_with(name, ("sqlalchemy",)) and name != "sqlalchemy.orm.Session"):
                problems.append(f"{path.name}:{node.lineno}: forbidden import {name}")
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            method = node.func.attr
            if layer in {"route", "service", "script"} and method in SESSION_OPERATIONS and (
                session_receiver(node.func.value)
                or (layer == "route" and method in {"execute", "scalar", "scalars", "query", "add_all", "flush", "refresh", "merge", "get_bind"})
            ):
                problems.append(f"{path.name}:{node.lineno}: direct session.{method}()")
            if layer in {"route", "repository", "script"} and method in TRANSACTIONS:
                problems.append(f"{path.name}:{node.lineno}: transaction.{method}() outside a service")
        if layer == "route" and isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            if any(isinstance(target, ast.Attribute) for target in targets):
                problems.append(f"{path.name}:{node.lineno}: attribute mutation in a route")
    return problems


def assert_boundary(paths, layer):
    problems = [problem for path in paths for problem in violations(path, layer)]
    assert not problems, "\n".join(problems)


def test_routes_delegate_persistence_and_transactions():
    assert_boundary((APP / "api" / "routes").glob("*.py"), "route")


def test_services_only_own_domain_rules_and_transaction_control():
    assert_boundary((APP / "services").rglob("*.py"), "service")


def test_repositories_never_commit_or_depend_on_services():
    repositories = sorted((APP / "repositories").glob("*.py"))
    assert repositories, "Expected explicit repository modules"
    assert_boundary(repositories, "repository")


def test_import_script_delegates_persistence():
    assert_boundary((APP.parent / "scripts").glob("*.py"), "script")
