"""backup.sh uploads to the backup bucket when one is set, else to the app's bucket."""

import os
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "backup.sh"

APP_ENV = "R2_KEY_ID=app-key\nR2_APPLICATION_KEY=app-secret\nR2_BUCKET_NAME=app-bucket\nR2_ENDPOINT=example.invalid\n"
BACKUP_ENV = (
    "BACKUP_R2_KEY_ID=backup-key\nBACKUP_R2_APPLICATION_KEY=backup-secret\nBACKUP_R2_BUCKET_NAME=backup-bucket\n"
)


def _stub(path: Path, body: str) -> None:
    path.write_text(f"#!/bin/bash\n{body}\n")
    path.chmod(0o755)


@pytest.mark.parametrize(
    ("env_text", "expected"),
    [
        (APP_ENV, "app-bucket app-key app-secret"),
        (APP_ENV + BACKUP_ENV, "backup-bucket backup-key backup-secret"),
    ],
)
def test_upload_and_pruning_use_the_expected_bucket(tmp_path: Path, env_text: str, expected: str) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(env_text)
    seen = tmp_path / "seen"
    _stub(tmp_path / "sudo", "head -c 4096 /dev/urandom")
    _stub(tmp_path / "python", f'cat >/dev/null; echo "$R2_BUCKET_NAME $R2_KEY_ID $R2_APPLICATION_KEY" >> "{seen}"')

    subprocess.run(
        ["bash", str(SCRIPT)],
        check=True,
        capture_output=True,
        env={
            "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}",
            "BACKUP_LOCAL_DIR": str(tmp_path / "dumps"),
            "BACKUP_RESTORE_CHECK": "0",
            "OYECHATS_ENV_FILE": str(env_file),
            "OYECHATS_VENV_PY": str(tmp_path / "python"),
        },
    )

    assert seen.read_text().splitlines() == [expected, expected]
