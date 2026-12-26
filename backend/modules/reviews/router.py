from typing import Annotated

from fastapi import APIRouter
from pydantic import Field

from backend.core.db import Db
from backend.core.validation import Form, Review
from backend.modules.accounts import Who, require_user

from . import service

router = APIRouter(prefix="/reviews", tags=["Отзывы"])


class NewReview(Form):
    rating: Annotated[int, Field(strict=True, ge=1, le=5)]
    review: Review


@router.get("/{product_id}", summary="Отзывы о товаре")
def view(product_id: str, who: Who, db: Db):
    with db.read() as tx:
        return service.view(tx, product_id, who.user_id)


@router.post("/{product_id}", status_code=201, summary="Написать отзыв")
def add(product_id: str, form: NewReview, who: Who, db: Db):
    user = require_user(who, "Войдите, чтобы написать отзыв.")
    with db.write() as tx:
        return service.add(tx, product_id, user, form.rating, form.review)
