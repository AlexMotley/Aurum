"""add dashboard widget series

Moves what a widget measures (metric, transaction type, account filter) off
the widget and onto a list of series, so a line chart can hold several.
Every existing widget keeps its settings as its one and only series.

Revision ID: a2f7c93e61d8
Revises: ce17cedfcbf4
Create Date: 2026-12-28 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a2f7c93e61d8'
down_revision: Union[str, None] = 'ce17cedfcbf4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _metric_type() -> sa.Enum:
    return sa.Enum('SUM', 'COUNT', name='dashboard_widget_metric', native_enum=False, length=10)


def _transaction_type() -> sa.Enum:
    return sa.Enum(
        'INCOME', 'EXPENSE', 'TRANSFER', name='dashboard_widget_transaction_type', native_enum=False, length=10
    )


def upgrade() -> None:
    op.create_table(
        'dashboard_widget_series',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('widget_id', sa.Integer(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('metric', _metric_type(), nullable=False),
        sa.Column('transaction_type', _transaction_type(), nullable=True),
        sa.Column('account_id', sa.Integer(), nullable=True),
        sa.Column('category_id', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['widget_id'], ['dashboard_widgets.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['account_id'], ['accounts.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['category_id'], ['categories.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_dashboard_widget_series_widget_id', 'dashboard_widget_series', ['widget_id'])
    op.execute(
        """
        INSERT INTO dashboard_widget_series (widget_id, position, metric, transaction_type, account_id)
        SELECT id, 0, metric, transaction_type, account_id FROM dashboard_widgets
        """
    )
    op.drop_column('dashboard_widgets', 'account_id')
    op.drop_column('dashboard_widgets', 'transaction_type')
    op.drop_column('dashboard_widgets', 'metric')


def downgrade() -> None:
    """The old shape has room for one series per widget: the first is kept,
    any further ones (and category filters) are lost."""
    op.add_column('dashboard_widgets', sa.Column('metric', _metric_type(), nullable=True))
    op.add_column('dashboard_widgets', sa.Column('transaction_type', _transaction_type(), nullable=True))
    op.add_column('dashboard_widgets', sa.Column('account_id', sa.Integer(), nullable=True))
    op.create_foreign_key(
        'dashboard_widgets_account_id_fkey', 'dashboard_widgets', 'accounts', ['account_id'], ['id'], ondelete='SET NULL'
    )
    op.execute(
        """
        UPDATE dashboard_widgets AS widget
        SET metric = series.metric, transaction_type = series.transaction_type, account_id = series.account_id
        FROM dashboard_widget_series AS series
        WHERE series.widget_id = widget.id AND series.position = 0
        """
    )
    op.alter_column('dashboard_widgets', 'metric', nullable=False)
    op.drop_index('ix_dashboard_widget_series_widget_id', table_name='dashboard_widget_series')
    op.drop_table('dashboard_widget_series')
