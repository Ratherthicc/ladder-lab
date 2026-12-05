"""Tests import the app without a real database, so DATABASE_URL gets a placeholder."""

import os

os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost:5432/test")
