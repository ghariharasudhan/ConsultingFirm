"""How a request staff created for a customer reached us.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-25

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0006'
down_revision: Union[str, None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Empty for every existing request: customers created them all.
    op.add_column('service_requests', sa.Column('source', sa.String(length=20), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('service_requests') as t:
        t.drop_column('source')
