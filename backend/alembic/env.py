from alembic import context
from app.core.config import get_settings
from app.db.session import get_engine
from app.models.base import Base


def run_migrations() -> None:
    if context.is_offline_mode():
        context.configure(
            url=get_settings().database_url.get_secret_value(),
            target_metadata=Base.metadata,
            literal_binds=True,
        )
        with context.begin_transaction():
            context.run_migrations()
        return

    engine = get_engine()
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()


run_migrations()
