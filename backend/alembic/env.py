from sqlalchemy import Connection

from alembic import context
from app.core.config import get_settings
from app.db.session import get_engine
from app.models import Base


def migrate(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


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

    connection = context.config.attributes.get("connection")
    if connection is not None:
        migrate(connection)
    else:
        with get_engine().connect() as connection:
            migrate(connection)


run_migrations()
