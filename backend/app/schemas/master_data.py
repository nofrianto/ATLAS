from pydantic import BaseModel, ConfigDict


class LanguageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class LanguageCreate(BaseModel):
    code: str
    name: str


class LanguageUpdate(BaseModel):
    code: str | None = None
    name: str | None = None


class NamedEntityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    description: str | None = None


class NamedEntityCreate(BaseModel):
    name: str
    description: str | None = None


class NamedEntityUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
