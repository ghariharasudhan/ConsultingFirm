"""Document type master, service fees and notes, timeline in days, "deployed" flag.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-22

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0002'
down_revision: Union[str, None] = '0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('document_types',
    sa.Column('code', sa.String(length=60), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('description', sa.String(length=500), nullable=True),
    sa.Column('is_active', sa.Boolean(), nullable=False),
    sa.Column('sort', sa.Integer(), nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('code'),
    sa.UniqueConstraint('name')
    )

    # services: is_active becomes deployed; the free-text timeline becomes days plus a condition
    with op.batch_alter_table('services') as t:
        t.alter_column('is_active', new_column_name='deployed', existing_type=sa.Boolean(), existing_nullable=False)
        t.add_column(sa.Column('timeline_min_days', sa.Integer(), nullable=True))
        t.add_column(sa.Column('timeline_max_days', sa.Integer(), nullable=True))
        t.add_column(sa.Column('timeline_working_days', sa.Boolean(), nullable=False, server_default=sa.false()))
        t.add_column(sa.Column('timeline_condition', sa.String(length=300), nullable=True))
    op.execute("UPDATE services SET timeline_condition = timeline_text")
    with op.batch_alter_table('services') as t:
        t.drop_column('timeline_text')
        t.alter_column('timeline_working_days', server_default=None, existing_type=sa.Boolean(), existing_nullable=False)
        t.create_index(op.f('ix_services_deployed'), ['deployed'])

    with op.batch_alter_table('service_documents') as t:
        t.add_column(sa.Column('explanation', sa.Text(), nullable=True))
        t.create_unique_constraint('uq_service_documents_service_name', ['service_id', 'name'])
    op.create_table('service_document_types',
    sa.Column('service_document_id', sa.Uuid(), nullable=False),
    sa.Column('document_type_id', sa.Uuid(), nullable=False),
    sa.Column('sort', sa.Integer(), nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['document_type_id'], ['document_types.id'], ),
    sa.ForeignKeyConstraint(['service_document_id'], ['service_documents.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('service_document_id', 'document_type_id', name='uq_service_document_types')
    )
    op.create_index(op.f('ix_service_document_types_service_document_id'), 'service_document_types', ['service_document_id'])
    op.create_index(op.f('ix_service_document_types_document_type_id'), 'service_document_types', ['document_type_id'])

    op.create_table('service_fees',
    sa.Column('service_id', sa.Uuid(), nullable=False),
    sa.Column('kind', sa.String(length=20), nullable=False),
    sa.Column('label', sa.String(length=200), nullable=False),
    sa.Column('amount_min', sa.Numeric(precision=14, scale=2), nullable=True),
    sa.Column('amount_max', sa.Numeric(precision=14, scale=2), nullable=True),
    sa.Column('unit', sa.String(length=60), nullable=True),
    sa.Column('note', sa.String(length=300), nullable=True),
    sa.Column('sort', sa.Integer(), nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['service_id'], ['services.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_service_fees_service_id'), 'service_fees', ['service_id'])
    op.create_table('service_notes',
    sa.Column('service_id', sa.Uuid(), nullable=False),
    sa.Column('kind', sa.String(length=20), nullable=False),
    sa.Column('text', sa.Text(), nullable=False),
    sa.Column('sort', sa.Integer(), nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['service_id'], ['services.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_service_notes_service_id'), 'service_notes', ['service_id'])

    with op.batch_alter_table('service_steps') as t:
        t.alter_column('name', type_=sa.String(length=400), existing_type=sa.String(length=200), existing_nullable=False)
    with op.batch_alter_table('work_items') as t:
        t.alter_column('name', type_=sa.String(length=400), existing_type=sa.String(length=200), existing_nullable=False)

    # The document type chosen for each uploaded file
    with op.batch_alter_table('request_documents') as t:
        t.add_column(sa.Column('explanation', sa.Text(), nullable=True))
    op.create_table('request_document_types',
    sa.Column('document_id', sa.Uuid(), nullable=False),
    sa.Column('document_type_id', sa.Uuid(), nullable=False),
    sa.Column('sort', sa.Integer(), nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['document_id'], ['request_documents.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['document_type_id'], ['document_types.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_request_document_types_document_id'), 'request_document_types', ['document_id'])
    for table in ('request_document_files', 'registration_documents'):
        with op.batch_alter_table(table) as t:
            t.add_column(sa.Column('document_type_id', sa.Uuid(), nullable=True))
            t.create_foreign_key(f'fk_{table}_document_type', 'document_types', ['document_type_id'], ['id'])


def downgrade() -> None:
    for table in ('registration_documents', 'request_document_files'):
        with op.batch_alter_table(table) as t:
            t.drop_constraint(f'fk_{table}_document_type', type_='foreignkey')
            t.drop_column('document_type_id')
    op.drop_table('request_document_types')
    with op.batch_alter_table('request_documents') as t:
        t.drop_column('explanation')
    # work_items.name and service_steps.name stay at 400 characters: shortening them could cut data
    op.drop_table('service_notes')
    op.drop_table('service_fees')
    op.drop_table('service_document_types')
    with op.batch_alter_table('service_documents') as t:
        t.drop_constraint('uq_service_documents_service_name', type_='unique')
        t.drop_column('explanation')
    with op.batch_alter_table('services') as t:
        t.add_column(sa.Column('timeline_text', sa.String(length=200), nullable=True))
    op.execute("UPDATE services SET timeline_text = substr(timeline_condition, 1, 200)")
    with op.batch_alter_table('services') as t:
        t.drop_index(op.f('ix_services_deployed'))
        t.alter_column('deployed', new_column_name='is_active', existing_type=sa.Boolean(), existing_nullable=False)
        t.drop_column('timeline_condition')
        t.drop_column('timeline_working_days')
        t.drop_column('timeline_max_days')
        t.drop_column('timeline_min_days')
    op.drop_table('document_types')
