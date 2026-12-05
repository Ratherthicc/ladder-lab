import os

# Tests must never need a real database URL just to import the app.
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost:5432/test")
