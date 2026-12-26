"""Хранение в SQLite.

Всё, что меняет данные, идёт внутри `_write()`: BEGIN IMMEDIATE сразу берёт блокировку
на запись, поэтому проверку и изменение не может разорвать параллельный запрос.
"""
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

from .products import FIELDS, PRODUCTS
from .rules import ShopError, check_quantity, totals

VERSION = 2
SCHEMA = """
CREATE TABLE products (
    id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    category TEXT NOT NULL, price INTEGER NOT NULL, stock INTEGER NOT NULL CHECK (stock >= 0),
    plate TEXT NOT NULL, size TEXT NOT NULL, weight TEXT NOT NULL, material TEXT NOT NULL,
    kit TEXT NOT NULL, description TEXT NOT NULL, details TEXT NOT NULL
);
CREATE TABLE cart_items (
    visitor TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL, PRIMARY KEY (visitor, product_id)
);
CREATE TABLE cart_promos (visitor TEXT PRIMARY KEY);
CREATE TABLE orders (
    id INTEGER PRIMARY KEY, visitor TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'processing', 'paid')),
    name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL,
    subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, delivery INTEGER NOT NULL,
    total INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE order_items (
    order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL,
    slug TEXT NOT NULL, plate TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL,
    quantity INTEGER NOT NULL
);
CREATE TABLE payments (
    id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
    amount INTEGER NOT NULL, last4 TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('processing', 'paid', 'declined')),
    reason TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""

SORTS = {"default": "id", "price_asc": "price, id", "price_desc": "price DESC, id"}


class Store:
    def __init__(self, path):
        self.path = Path(path)
        self._keep_old_version()
        with self._write() as db:
            if db.execute("PRAGMA user_version").fetchone()[0] == 0:
                for statement in SCHEMA.split(";"):
                    db.execute(statement)
                db.executemany(
                    f"INSERT INTO products ({', '.join(FIELDS)})"
                    f" VALUES ({', '.join('?' * len(FIELDS))})", PRODUCTS)
                db.execute(f"PRAGMA user_version = {VERSION}")
            # Если сайт остановили во время оплаты, ответа банка уже не будет.
            for row in db.execute("SELECT id, order_id FROM payments WHERE status = 'processing'"
                                  ).fetchall():
                self._decline(db, row["id"], row["order_id"], "Оплата прервалась.")

    def _keep_old_version(self):
        """База прежней версии не удаляется, а переименовывается."""
        if not self.path.exists():
            return
        with closing(self._connect()) as db:
            version = db.execute("PRAGMA user_version").fetchone()[0]
            used = db.execute("SELECT 1 FROM sqlite_master").fetchone()
        if used and version != VERSION:
            self.path.replace(self.path.with_suffix(f".v{version}.db"))

    def _connect(self):
        db = sqlite3.connect(self.path, isolation_level=None, timeout=15)
        db.row_factory = sqlite3.Row
        return db

    @contextmanager
    def _write(self):
        with closing(self._connect()) as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                yield db
            except BaseException:
                db.execute("ROLLBACK")
                raise
            db.execute("COMMIT")

    def _all(self, sql, *values):
        with closing(self._connect()) as db:
            return [dict(row) for row in db.execute(sql, values)]

    # Каталог

    def categories(self):
        return [row["category"] for row in self._all(
            "SELECT category FROM products GROUP BY category ORDER BY MIN(id)")]

    def products(self, query="", category="", sort="default"):
        rows = self._all(f"SELECT * FROM products ORDER BY {SORTS.get(sort, SORTS['default'])}")
        # LOWER() в SQLite не понимает кириллицу, поэтому сравниваем в Python.
        needle = query.strip().casefold()
        return [p for p in rows
                if needle in p["name"].casefold() and category in ("", p["category"])]

    def product(self, product_id):
        with closing(self._connect()) as db:
            return self._product(db, product_id)

    @staticmethod
    def _product(db, product_id):
        try:
            row = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        except OverflowError:  # число больше, чем помещается в INTEGER
            row = None
        if row is None:
            raise ShopError("Такого товара нет.", 404)
        return dict(row)

    # Корзина

    def cart(self, visitor):
        with closing(self._connect()) as db:
            return self._cart(db, visitor)

    @staticmethod
    def _cart(db, visitor):
        items = [dict(row) for row in db.execute(
            "SELECT p.id AS product_id, p.slug, p.name, p.plate, p.price, p.stock, c.quantity,"
            " p.price * c.quantity AS sum FROM cart_items c JOIN products p ON p.id = c.product_id"
            " WHERE c.visitor = ? ORDER BY c.rowid", (visitor,))]
        promo = db.execute("SELECT 1 FROM cart_promos WHERE visitor = ?", (visitor,)).fetchone()
        return {
            "items": items,
            "count": sum(item["quantity"] for item in items),
            "promo": bool(promo),
            **totals(sum(item["sum"] for item in items), bool(promo)),
        }

    def add_to_cart(self, visitor, product_id, quantity):
        with self._write() as db:
            stock = self._product(db, product_id)["stock"]
            check_quantity(quantity, stock)
            row = db.execute("SELECT quantity FROM cart_items WHERE visitor = ? AND product_id = ?",
                             (visitor, product_id)).fetchone()
            check_quantity(quantity + (row["quantity"] if row else 0), stock)
            db.execute("INSERT INTO cart_items VALUES (?, ?, ?) ON CONFLICT DO UPDATE"
                       " SET quantity = quantity + excluded.quantity",
                       (visitor, product_id, quantity))
            return self._cart(db, visitor)

    def change_cart(self, visitor, product_id, quantity):
        """Меняет количество. None убирает товар."""
        with self._write() as db:
            stock = self._product(db, product_id)["stock"]
            where = (visitor, product_id)
            if quantity is None:
                changed = db.execute(
                    "DELETE FROM cart_items WHERE visitor = ? AND product_id = ?", where)
            else:
                check_quantity(quantity, stock)
                changed = db.execute("UPDATE cart_items SET quantity = ?"
                                     " WHERE visitor = ? AND product_id = ?", (quantity, *where))
            if not changed.rowcount:
                raise ShopError("Этого товара нет в корзине.", 404)
            return self._cart(db, visitor)

    def apply_promo(self, visitor):
        with self._write() as db:
            db.execute("INSERT OR IGNORE INTO cart_promos VALUES (?)", (visitor,))
            return self._cart(db, visitor)

    # Заказ

    def create_order(self, visitor, customer):
        """Превращает корзину в заказ. Повторный запрос увидит уже пустую корзину."""
        with self._write() as db:
            cart = self._cart(db, visitor)
            if not cart["items"]:
                raise ShopError("Корзина пуста.")
            self._check_stock(db, cart["items"])
            order_id = db.execute(
                "INSERT INTO orders (visitor, name, phone, email, address, subtotal, discount,"
                " delivery, total) VALUES (:visitor, :name, :phone, :email, :address, :subtotal,"
                " :discount, :delivery, :total)", {"visitor": visitor, **customer, **cart}).lastrowid
            db.executemany(
                "INSERT INTO order_items VALUES (:order_id, :product_id, :slug, :plate, :name,"
                " :price, :quantity)", [{"order_id": order_id, **item} for item in cart["items"]])
            db.execute("DELETE FROM cart_items WHERE visitor = ?", (visitor,))
            db.execute("DELETE FROM cart_promos WHERE visitor = ?", (visitor,))
            return order_id

    def order(self, visitor, order_id):
        """Чужой заказ неотличим от несуществующего."""
        with closing(self._connect()) as db:
            return self._order(db, visitor, order_id)

    @staticmethod
    def _order(db, visitor, order_id):
        try:
            row = db.execute("SELECT * FROM orders WHERE id = ? AND visitor = ?",
                             (order_id, visitor)).fetchone()
        except OverflowError:
            row = None
        if row is None:
            raise ShopError("Такого заказа нет.", 404)
        order = dict(row)
        del order["visitor"]
        for key, table in (("items", "order_items"), ("payments", "payments")):
            order[key] = [dict(item) for item in db.execute(
                f"SELECT * FROM {table} WHERE order_id = ? ORDER BY rowid", (order_id,))]
        return order

    def orders(self, visitor):
        return self._all("SELECT * FROM orders WHERE visitor = ? ORDER BY id DESC", visitor)

    # Оплата

    def _check_stock(self, db, items):
        for item in items:
            try:
                check_quantity(item["quantity"], self._product(db, item["product_id"])["stock"])
            except ShopError as error:
                raise ShopError(f"{item['name']}: {error.message}", error.status) from error

    def start_payment(self, visitor, order_id, last4):
        """Резервирует товар и занимает заказ. Вторая оплата того же заказа получит 409."""
        with self._write() as db:
            order = self._order(db, visitor, order_id)
            if order["status"] == "paid":
                raise ShopError("Этот заказ уже оплачен.", 409)
            if order["status"] == "processing":
                raise ShopError("Оплата этого заказа уже идёт.", 409)
            self._check_stock(db, order["items"])
            db.executemany("UPDATE products SET stock = stock - :quantity WHERE id = :product_id",
                           order["items"])
            db.execute("UPDATE orders SET status = 'processing' WHERE id = ?", (order_id,))
            return db.execute(
                "INSERT INTO payments (order_id, amount, last4, status)"
                " VALUES (?, ?, ?, 'processing')", (order_id, order["total"], last4)).lastrowid

    def finish_payment(self, payment_id, order_id, reason=None):
        """reason — причина отказа. При отказе товар возвращается на склад."""
        with self._write() as db:
            if reason:
                self._decline(db, payment_id, order_id, reason)
            else:
                db.execute("UPDATE payments SET status = 'paid' WHERE id = ?", (payment_id,))
                db.execute("UPDATE orders SET status = 'paid' WHERE id = ?", (order_id,))

    @staticmethod
    def _decline(db, payment_id, order_id, reason):
        db.execute("UPDATE payments SET status = 'declined', reason = ? WHERE id = ?",
                   (reason, payment_id))
        db.execute("UPDATE orders SET status = 'new' WHERE id = ?", (order_id,))
        for item in db.execute("SELECT product_id, quantity FROM order_items WHERE order_id = ?",
                               (order_id,)).fetchall():
            db.execute("UPDATE products SET stock = stock + ? WHERE id = ?",
                       (item["quantity"], item["product_id"]))
