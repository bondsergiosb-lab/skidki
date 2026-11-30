"""Sportano — спорт и обувь (Nike, adidas, Salomon, The North Face…). Распродажа — фильтр ?rozprodazh=1 в разделах.

Данные товара лежат в карточке, в атрибуте data-product (JSON): название, бренд, цена до и после скидки.
"""
import html as htmllib
import json
import re

from ..models import Item

NAME = "Sportano"
SITE = "https://sportano.ua"
SECTIONS = [
    ("/zhinka/zhinoche-vzuttja", "women"), ("/zhinka/zhinochij-odjag", "women"), ("/zhinka/zhinochi-aksesuari", "women"),
    ("/cholovik/choloviche-vzuttja", "men"), ("/cholovik/cholovichij-odjag", "men"), ("/cholovik/cholovichi-aksesuari", "men"),
]
PAGES = 8

_CARD = re.compile(r'class="product-card product-card--type')


def parse(page: str, audience: str):
    starts = [m.start() for m in _CARD.finditer(page)]
    for a, b in zip(starts, starts[1:] + [len(page)]):
        card = page[a:b]
        data, link = re.search(r'data-product="([^"]+)"', card), re.search(r'href="(https://sportano\.ua/p/[^"]+)"', card)
        if not (data and link):
            continue
        d = json.loads(htmllib.unescape(data.group(1)))
        attrs = d.get("attributes") or {}
        price, old = float(d.get("finalPrice") or 0), float(d.get("price") or 0)
        if not attrs.get("name") or not price or price >= old or d.get("stockStatus") is False:
            continue
        img = re.search(r'src="(https://sportano\.ua/img/[^"]+)"', card)
        yield Item(
            store="sportano",
            sku=str(attrs.get("sku") or link.group(1).split("/")[4]),
            title=attrs["name"],
            url=link.group(1),
            image=img.group(1) if img else "",
            price=price,
            old_price=old,
            brand=attrs.get("brand") or "",
            path=(d.get("categories") or {}).get("storeDefault", ""),
            audience=audience,
        )


def scrape(http):
    for path, audience in SECTIONS:
        seen = set()
        for n in range(1, PAGES + 1):
            html = http.get_optional(f"{SITE}{path}?{f'p={n}&' if n > 1 else ''}rozprodazh=1")
            items = [it for it in parse(html, audience) if it.sku not in seen] if html else []
            if not items:
                break
            seen.update(it.sku for it in items)
            yield from items
