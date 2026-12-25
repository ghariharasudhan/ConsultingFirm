"""Excel export of an on-screen list. The screen already loaded the rows through its own endpoint, which checks
permissions, and posts them here to be formatted. This route reads nothing from the database."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, model_validator

from app.api.deps import staff
from app.services.excel import workbook_response

router = APIRouter(prefix="/exports", tags=["exports"], dependencies=[Depends(staff)])


class ExportColumn(BaseModel):
    header: str = Field(min_length=1, max_length=120)
    money: bool = False


class GridExport(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    columns: list[ExportColumn] = Field(min_length=1, max_length=60)
    rows: list[list[str | int | float | bool | None]] = Field(max_length=20_000)

    @model_validator(mode="after")
    def _rows_match_columns(self):
        if any(len(r) != len(self.columns) for r in self.rows):
            raise ValueError("Every row needs one value per column.")
        return self


@router.post("/xlsx")
def export_grid(body: GridExport):
    return workbook_response(body.title, [c.header for c in body.columns], body.rows,
                             {i for i, c in enumerate(body.columns) if c.money})
