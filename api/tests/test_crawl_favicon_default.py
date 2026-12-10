"""A feature that is off by default must stay off until someone turns it on."""

import os

import pytest


def test_the_favicon_avatar_flag_is_shipped_off_in_code():
    from app.config import CRAWL_FAVICON_AVATAR_ENABLED

    if os.getenv("CRAWL_FAVICON_AVATAR_ENABLED"):
        pytest.skip("explicitly overridden in this environment")
    assert CRAWL_FAVICON_AVATAR_ENABLED is False
