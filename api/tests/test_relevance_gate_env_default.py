"""The gate's default must survive an empty-but-present env var.

The server's ``.env`` can hold the key with no value. systemd's
``EnvironmentFile=`` then sets it to ``""``, and ``os.getenv(name, default)``
returns the empty string rather than the default, so the code default would
never apply in production and scope enforcement would run off.
"""

import importlib

import pytest

import app.services.relevance_gate as relevance_gate


@pytest.fixture
def reload_gate(monkeypatch):
    def _reload(value):
        if value is None:
            monkeypatch.delenv("RELEVANCE_GATE_ENABLED", raising=False)
        else:
            monkeypatch.setenv("RELEVANCE_GATE_ENABLED", value)
        return importlib.reload(relevance_gate).RELEVANCE_GATE_ENABLED

    yield _reload
    # Restore the module to whatever the ambient environment implies so later
    # tests in the same session see the real constant.
    importlib.reload(relevance_gate)


def test_empty_env_var_falls_back_to_enabled(reload_gate):
    """The production failure mode: key present, value empty."""
    assert reload_gate("") is True


def test_absent_env_var_is_enabled(reload_gate):
    assert reload_gate(None) is True


def test_explicit_false_still_disables(reload_gate):
    for value in ("false", "0", "no", "FALSE"):
        assert reload_gate(value) is False, value


def test_explicit_true_enables(reload_gate):
    for value in ("true", "1", "yes", "TRUE"):
        assert reload_gate(value) is True, value
