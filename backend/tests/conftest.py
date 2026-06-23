import os
from pathlib import Path

from dotenv import load_dotenv

# Load backend/.env so tests can read STAFF_EMAIL/STAFF_PASSWORD (and other config)
# from the environment instead of hardcoding secrets in the test files.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
