from datetime import datetime

from pydantic import BaseModel, EmailStr, ConfigDict


class RoleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    description: str | None = None


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    description: str | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: EmailStr
    phone: str | None = None
    avatar_url: str | None = None
    is_active: bool
    created_at: datetime
    role: RoleOut
    department: DepartmentOut | None = None


class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role_id: int
    department_id: int | None = None
    phone: str | None = None


class ProfileUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    password: str | None = None


class UserUpdate(BaseModel):
    full_name: str | None = None
    email: EmailStr | None = None
    password: str | None = None
    role_id: int | None = None
    department_id: int | None = None
    phone: str | None = None
    is_active: bool | None = None
