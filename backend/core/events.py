"""События внутри монолита: модуль сообщает о факте и не знает, кто его слушает.

Слушатели работают в той же транзакции. Ошибка любого из них отменяет всё действие.
"""
from collections import defaultdict

_listeners = defaultdict(list)


def on(name):
    def add(listener):
        _listeners[name].append(listener)
        return listener
    return add


def emit(name, tx, **data):
    for listener in _listeners[name]:
        listener(tx, **data)
