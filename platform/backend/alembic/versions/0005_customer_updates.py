"""What staff learnt about a customer, and how.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-25

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

import app.core.db


# revision identifiers, used by Alembic.
revision: str = '0005'
down_revision: Union[str, None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('customer_updates',
        sa.Column('customer_id', sa.Uuid(), nullable=False),
        sa.Column('source', sa.String(length=20), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('changes', sa.JSON(), nullable=False),
        sa.Column('by_id', sa.Uuid(), nullable=False),
        sa.Column('by_label', sa.String(length=200), nullable=False),
        sa.Column('created_at', app.core.db.UTCDateTime(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(['by_id'], ['users.id']),
        sa.ForeignKeyConstraint(['customer_id'], ['customers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_customer_updates_customer_id'), 'customer_updates', ['customer_id'])
    op.create_index(op.f('ix_customer_updates_created_at'), 'customer_updates', ['created_at'])


def downgrade() -> None:
    op.drop_table('customer_updates')
