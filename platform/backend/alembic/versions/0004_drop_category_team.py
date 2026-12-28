"""A category no longer has a team of its own; only services do.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-25

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0004'
down_revision: Union[str, None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('service_categories') as t:
        t.drop_index(op.f('ix_service_categories_team_id'))
        t.drop_constraint('fk_service_categories_team_id', type_='foreignkey')
        t.drop_column('team_id')


def downgrade() -> None:
    with op.batch_alter_table('service_categories') as t:
        t.add_column(sa.Column('team_id', sa.Uuid(), nullable=True))
        t.create_foreign_key('fk_service_categories_team_id', 'teams', ['team_id'], ['id'])
        t.create_index(op.f('ix_service_categories_team_id'), ['team_id'])
