"""Turns tabular results into an .xlsx download, so headers, number formats and file names are the same everywhere."""

import io
import re
from collections.abc import Sequence

from fastapi import Response
from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _append(ws, values: Sequence) -> None:
    # Control characters (pasted into remarks) would make openpyxl refuse the whole file.
    ws.append([ILLEGAL_CHARACTERS_RE.sub("", v) if isinstance(v, str) else v for v in values])
    # openpyxl reads a string starting with "=" as a formula; record text must stay text.
    for cell in ws[ws.max_row]:
        if cell.data_type == "f":
            cell.data_type = "s"


def workbook_response(title: str, headers: Sequence[str], rows: Sequence[Sequence], money_columns: set[int]) -> Response:
    wb = Workbook()
    ws = wb.active
    ws.title = re.sub(r"[\\/*?:\[\]]", "", title)[:31] or "Report"
    _append(ws, [title])
    ws["A1"].font = Font(bold=True, size=13)
    ws.append([])
    _append(ws, headers)
    header_row = ws.max_row
    for cell in ws[header_row]:
        cell.font = Font(bold=True)
    widths = [len(h) for h in headers]
    for row in rows:
        _append(ws, row)
        for i, v in enumerate(row):
            widths[i] = max(widths[i], min(len(str(v)) if v is not None else 0, 60))
    for i in money_columns:
        for (cell,) in ws.iter_rows(min_row=header_row + 1, min_col=i + 1, max_col=i + 1):
            cell.number_format = "#,##0.00"
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w + 2
    ws.freeze_panes = ws.cell(row=header_row + 1, column=1)
    buf = io.BytesIO()
    wb.save(buf)
    name = re.sub(r"[^A-Za-z0-9]+", "-", title).strip("-").lower() or "export"
    return Response(buf.getvalue(), media_type=XLSX, headers={
        "Content-Disposition": f'attachment; filename="{name}.xlsx"', "Cache-Control": "private, no-store"})
