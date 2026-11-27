"""Configuración de la base de datos SQLAlchemy + sesión."""

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    future=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    future=True,
)

Base = declarative_base()


def get_db():
    """Generator de sesión de BD para usar como dependency de FastAPI."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
