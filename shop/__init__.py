"""Страницы и JSON API магазина."""
import os
import secrets
from pathlib import Path

from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from werkzeug.exceptions import HTTPException

from . import bank, rules
from .rules import ShopError
from .store import Store

STATUSES = {"new": "Ждёт оплаты", "processing": "Оплачивается", "paid": "Оплачен"}


def _secret_key(folder):
    """Ключ хранится рядом с базой, чтобы корзина переживала перезапуск."""
    path = folder / "secret.key"
    if not path.exists():
        path.write_text(secrets.token_hex(32), encoding="ascii")
    return path.read_text(encoding="ascii")


def create_app(database=None, bank_delay=2.5):
    """bank_delay — сколько секунд отвечает банк. Это окно для проверки гонки."""
    app = Flask(__name__)
    folder = Path(app.root_path).parent / "instance"
    folder.mkdir(exist_ok=True)
    app.secret_key = os.environ.get("SHOP_SECRET_KEY") or _secret_key(folder)
    app.config.update(SESSION_COOKIE_SAMESITE="Lax", MAX_CONTENT_LENGTH=64 * 1024)
    app.json.ensure_ascii = False
    store = Store(database or folder / "shop.db")

    @app.template_filter("money")
    def money(value):
        return f"{value:,}".replace(",", "\u00a0") + "\u00a0₸"

    @app.template_filter("plural")
    def plural(count, one, few, many):
        if count % 10 == 1 and count % 100 != 11:
            word = one
        elif count % 10 in (2, 3, 4) and count % 100 not in (12, 13, 14):
            word = few
        else:
            word = many
        return f"{count}\u00a0{word}"

    @app.before_request
    def remember_visitor():
        # В cookie лежит только номер посетителя: корзина и заказы хранятся в базе.
        if request.endpoint != "static" and "visitor" not in session:
            session["visitor"] = secrets.token_hex(16)

    def visitor():
        return session["visitor"]

    def body():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise ShopError("Ожидается JSON-объект.")
        return data

    @app.context_processor
    def shared():
        return {"cart": store.cart(session.get("visitor", "")), "rules": rules,
                "statuses": STATUSES}

    # Страницы

    @app.get("/")
    def index():
        products = store.products()
        covers = {}
        for product in products:
            covers.setdefault(product["category"], []).append(product)
        return render_template("index.html", covers=covers,
                               feature=next(p for p in products if p["slug"] == "cone"))

    @app.get("/catalog")
    def catalog():
        filters = {
            "q": request.args.get("q", "")[:100],
            "category": request.args.get("category", ""),
            "sort": request.args.get("sort", "default"),
        }
        return render_template(
            "catalog.html", filters=filters, categories=store.categories(),
            products=store.products(filters["q"], filters["category"], filters["sort"]))

    @app.get("/products/<int:product_id>")
    def product_page(product_id):
        product = store.product(product_id)
        related = [p for p in store.products(category=product["category"]) if p != product]
        related += [p for p in store.products() if p["category"] != product["category"]]
        return render_template("product.html", product=product, related=related[:4])

    @app.get("/cart")
    def cart_page():
        return render_template("cart.html")

    @app.get("/checkout")
    def checkout_page():
        if not store.cart(visitor())["items"]:
            return redirect(url_for("cart_page"))
        return render_template("checkout.html")

    @app.get("/orders")
    def orders_page():
        return render_template("orders.html", orders=store.orders(visitor()))

    @app.get("/orders/<int:order_id>")
    def order_page(order_id):
        return render_template("order.html", order=store.order(visitor(), order_id))

    @app.get("/orders/<int:order_id>/payment")
    def payment_page(order_id):
        order = store.order(visitor(), order_id)
        if order["status"] == "paid":
            return redirect(url_for("order_page", order_id=order_id))
        return render_template("payment.html", order=order, test_cards=bank.TEST_CARDS)

    # API

    @app.get("/api/products")
    def api_products():
        return jsonify(store.products(request.args.get("q", ""), request.args.get("category", ""),
                                      request.args.get("sort", "default")))

    @app.get("/api/products/<int:product_id>")
    def api_product(product_id):
        return jsonify(store.product(product_id))

    @app.get("/api/cart")
    def api_cart():
        return jsonify(store.cart(visitor()))

    @app.post("/api/cart/items")
    def api_add():
        data = body()
        if type(data.get("product_id")) is not int:
            raise ShopError("Укажите товар.")
        cart = store.add_to_cart(visitor(), data["product_id"], data.get("quantity", 1))
        return jsonify(cart), 201

    @app.patch("/api/cart/items/<int:product_id>")
    def api_change(product_id):
        quantity = body().get("quantity")
        if quantity is None:
            raise ShopError("Укажите целое количество от 1 до 10.")
        return jsonify(store.change_cart(visitor(), product_id, quantity))

    @app.delete("/api/cart/items/<int:product_id>")
    def api_remove(product_id):
        return jsonify(store.change_cart(visitor(), product_id, None))

    @app.post("/api/cart/promo")
    def api_promo():
        if not rules.is_promo(body().get("code")):
            raise ShopError("Такого промокода нет. Проверьте написание.")
        if store.cart(visitor())["subtotal"] < rules.PROMO_MIN_SUBTOTAL:
            raise ShopError(f"Промокод действует от {money(rules.PROMO_MIN_SUBTOTAL)}.")
        return jsonify(store.apply_promo(visitor()))

    @app.post("/api/orders")
    def api_create_order():
        order_id = store.create_order(visitor(), rules.check_customer(body()))
        return jsonify(id=order_id, url=url_for("payment_page", order_id=order_id)), 201

    @app.get("/api/orders/<int:order_id>")
    def api_order(order_id):
        return jsonify(store.order(visitor(), order_id))

    @app.post("/api/orders/<int:order_id>/payment")
    def api_pay(order_id):
        # Номер карты живёт только в этой функции: в базу идут последние 4 цифры.
        number = bank.check_card(body())
        payment_id = store.start_payment(visitor(), order_id, number[-4:])
        reason = "Банк не ответил. Повторите оплату."
        try:
            reason = bank.charge(number, bank_delay)
        finally:
            store.finish_payment(payment_id, order_id, reason)
        if reason:
            raise ShopError(reason, 402)
        return jsonify(store.order(visitor(), order_id))

    # Ошибки

    def fail(message, status, fields=None):
        if request.path.startswith("/api/"):
            return jsonify(error=message, fields=fields or {}), status
        return render_template("error.html", message=message, status=status), status

    @app.errorhandler(ShopError)
    def shop_error(error):
        return fail(error.message, error.status, error.fields)

    @app.errorhandler(HTTPException)
    def http_error(error):
        messages = {404: "Такой страницы нет.", 405: "Этот метод не поддерживается."}
        return fail(messages.get(error.code, "Не удалось обработать запрос."), error.code)

    return app
