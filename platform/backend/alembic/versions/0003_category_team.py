"""The team that does a service category.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-23

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0003'
down_revision: Union[str, None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('service_categories') as t:
        t.add_column(sa.Column('team_id', sa.Uuid(), nullable=True))
        t.create_foreign_key('fk_service_categories_team_id', 'teams', ['team_id'], ['id'])
        t.create_index(op.f('ix_service_categories_team_id'), ['team_id'])
    # A category whose services all sit with one team belongs to that team; a split one stays unmapped.
    op.execute("""
        UPDATE service_categories SET team_id = (
            SELECT s.team_id FROM services s WHERE s.category_id = service_categories.id LIMIT 1)
        WHERE (SELECT COUNT(DISTINCT s.team_id) FROM services s WHERE s.category_id = service_categories.id) = 1
    """)


def downgrade() -> None:
    with op.batch_alter_table('service_categories') as t:
        t.drop_index(op.f('ix_service_categories_team_id'))
        t.drop_constraint('fk_service_categories_team_id', type_='foreignkey')
        t.drop_column('team_id')
