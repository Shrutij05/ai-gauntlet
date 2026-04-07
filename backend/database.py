import aiosqlite
import os

_db_dir = os.path.join(os.path.dirname(__file__), 'db')
os.makedirs(_db_dir, exist_ok=True)
DB_PATH = os.path.join(_db_dir, 'reviews.db')


async def get_db():
    async with aiosqlite.connect(DB_PATH) as db:
        yield db


async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS upload (
                upload_id TEXT PRIMARY KEY,
                filename TEXT,
                row_count INTEGER,
                status TEXT DEFAULT 'pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS review (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                upload_id TEXT,
                review_id TEXT,
                product TEXT,
                review_text TEXT,
                date TEXT,
                theme TEXT,
                sentiment TEXT,
                key_phrases TEXT,
                FOREIGN KEY (upload_id) REFERENCES upload(upload_id)
            )
        """)
        await db.commit()
