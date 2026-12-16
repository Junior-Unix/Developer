#!/usr/bin/env python3
"""Local hortifruti storefront and admin API; all data stays in this folder."""

import json
import os
import random
import struct
import sys
import tempfile
import threading
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
SOFTWARE_ROOT = ROOT.parent / "software"
DATA_ROOT = Path(os.environ.get("DATA_DIR", ROOT)).resolve()
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8000"))
CLIENTS_FILE = DATA_ROOT / "clientes.dat"
LEGACY_CLIENTS_FILE = DATA_ROOT / "cliente.dat"
PRODUCTS_FILE = DATA_ROOT / "produtos.dat"
STOCK_FILE = DATA_ROOT / "estoque.dat"
ORDERS_FILE = DATA_ROOT / "pedidos.dat"
CLIENT_STRUCT = struct.Struct("<i100s200s")
PRODUCT_STRUCT = struct.Struct("<i64s24s8sii")
STOCK_STRUCT = struct.Struct("<ii")
MARKUP_PERCENT = 40
QUOTE_DATE = "14/12/2026"
QUOTE_URL = (
    "https://www.ceasa.pr.gov.br/sites/ceasa/files/documento/"
    "2026-12/cotacaopdf14122026.pdf"
)
DATA_LOCK = threading.RLock()


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def catalog_seed():
    # Each entry: name, category, sale unit, quoted package cents,
    # package quantity in thousandths of the sale unit, and unit equivalent.
    # For kg products, one sale unit is 1 kg; fruit sold individually uses
    # an explicitly estimated average weight in grams.
    source_rows = [
        ("Maçã Fuji", "Frutas", "kg", 12000, 18000, 1000),
        ("Maçã Fuji", "Frutas", "un", 12000, 18000, 180),
        ("Banana Prata", "Frutas", "kg", 7000, 20000, 1000),
        ("Banana Prata", "Frutas", "un", 7000, 20000, 160),
        ("Banana Caturra", "Frutas", "kg", 4500, 20000, 1000),
        ("Banana Caturra", "Frutas", "un", 4500, 20000, 150),
        ("Abacaxi Havaí", "Frutas", "kg", 6500, 18000, 1000),
        ("Laranja Bahia", "Frutas", "kg", 9000, 20000, 1000),
        ("Laranja Bahia", "Frutas", "un", 9000, 20000, 200),
        ("Limão Tahiti", "Frutas", "kg", 9000, 23000, 1000),
        ("Mamão Papaya", "Frutas", "kg", 9000, 8000, 1000),
        ("Manga Haden", "Frutas", "kg", 6000, 6000, 1000),
        ("Maracujá azedo", "Frutas", "kg", 26000, 12000, 1000),
        ("Melancia redonda", "Frutas", "kg", 240, 1000, 1000),
        ("Melão amarelo", "Frutas", "kg", 11000, 10000, 1000),
        ("Morango tipo 1", "Frutas", "kg", 2000, 1200, 1000),
        ("Uva Benitaka", "Frutas", "kg", 7500, 8000, 1000),
        ("Abóbora menina", "Legumes", "kg", 5000, 20000, 1000),
        ("Abobrinha verde", "Legumes", "kg", 6500, 20000, 1000),
        ("Berinjela", "Legumes", "kg", 4000, 12000, 1000),
        ("Chuchu", "Legumes", "kg", 5500, 20000, 1000),
        ("Pepino salada", "Legumes", "kg", 5000, 20000, 1000),
        ("Pimentão verde", "Legumes", "kg", 5000, 12000, 1000),
        ("Tomate caqui", "Legumes", "kg", 2500, 2000, 1000),
        ("Batata escovada", "Legumes", "kg", 9000, 25000, 1000),
        ("Batata-doce branca", "Legumes", "kg", 7000, 20000, 1000),
        ("Beterraba", "Legumes", "kg", 8000, 20000, 1000),
        ("Cebola nacional", "Legumes", "kg", 13000, 20000, 1000),
        ("Cenoura", "Legumes", "kg", 3500, 20000, 1000),
        ("Alface crespa", "Verduras", "un", 2000, 7500, 300),
        ("Couve manteiga", "Verduras", "maço", 200, 400, 400),
        ("Repolho verde", "Verduras", "un", 400, 1000, 1000),
        ("Alho roxo nacional", "Legumes", "kg", 11000, 10000, 1000),
        ("Espinafre", "Verduras", "maço", 300, 400, 400),
        ("Almeirão", "Verduras", "maço", 200, 300, 300),
        ("Cebolinha", "Verduras", "maço", 3000, 400, 400),
        ("Cheiro-verde", "Verduras", "maço", 2500, 400, 400),
    ]

    products = []
    stock = {}
    for product_id, row in enumerate(source_rows, start=1):
        name, category, unit, quote_cents, package_quantity, unit_quantity = row
        reference_cents = (
            quote_cents * unit_quantity + package_quantity // 2
        ) // package_quantity
        retail_cents = (reference_cents * (100 + MARKUP_PERCENT) + 50) // 100
        products.append({
            "id": product_id,
            "name": name,
            "category": category,
            "unit": unit,
            "priceCents": retail_cents,
            "marketReferenceCents": reference_cents,
        })
        stock[product_id] = 100000 if unit == "kg" else 500000
    return products, stock


def fixed_bytes(value, length):
    encoded = value.encode("utf-8")
    if len(encoded) >= length:
        raise ValueError(f"Campo excede o limite de {length - 1} bytes: {value}")
    return encoded.ljust(length, b"\0")


def encode_products(products):
    return b"".join(
        PRODUCT_STRUCT.pack(
            product["id"],
            fixed_bytes(product["name"], 64),
            fixed_bytes(product["category"], 24),
            fixed_bytes(product["unit"], 8),
            product["priceCents"],
            product["marketReferenceCents"],
        )
        for product in products
    )


def encode_stock(stock):
    return b"".join(
        STOCK_STRUCT.pack(product_id, quantity)
        for product_id, quantity in sorted(stock.items())
    )


def atomic_write(path, content):
    handle, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=DATA_ROOT)
    try:
        with os.fdopen(handle, "wb") as temporary_file:
            temporary_file.write(content)
            temporary_file.flush()
            os.fsync(temporary_file.fileno())
        os.replace(temporary_name, path)
    except OSError:
        try:
            os.unlink(temporary_name)
        except FileNotFoundError:
            pass
        raise


def atomic_write_many(updates):
    originals = {
        path: path.read_bytes() if path.exists() else None
        for path in updates
    }
    written = []
    try:
        for path, content in updates.items():
            atomic_write(path, content)
            written.append(path)
    except OSError as error:
        rollback_errors = []
        for path in reversed(written):
            try:
                original = originals[path]
                if original is None:
                    path.unlink(missing_ok=True)
                else:
                    atomic_write(path, original)
            except OSError as rollback_error:
                rollback_errors.append(f"{path.name}: {rollback_error}")
        if rollback_errors:
            raise OSError(
                f"{error}; falha ao restaurar " + "; ".join(rollback_errors)
            ) from error
        raise


def encode_clients(clients):
    records = []
    for client in clients:
        records.append(CLIENT_STRUCT.pack(
            client["id"],
            fixed_bytes(client["name"], 100),
            fixed_bytes(client["address"], 200),
        ))
    return b"".join(records)


def decode_fixed(value):
    return value.split(b"\0", 1)[0].decode("utf-8", errors="replace").strip()


def ensure_data_files():
    products, stock = catalog_seed()
    if not PRODUCTS_FILE.exists():
        atomic_write(PRODUCTS_FILE, encode_products(products))
    if not STOCK_FILE.exists():
        atomic_write(STOCK_FILE, encode_stock(stock))
    if not CLIENTS_FILE.exists():
        if LEGACY_CLIENTS_FILE.exists():
            legacy = LEGACY_CLIENTS_FILE.read_bytes()
            if len(legacy) % CLIENT_STRUCT.size:
                raise ValueError("cliente.dat contém um registro incompleto.")
            atomic_write(CLIENTS_FILE, legacy)
        else:
            atomic_write(CLIENTS_FILE, b"")
    if not ORDERS_FILE.exists():
        atomic_write(ORDERS_FILE, b"[]\n")
    product_ids = {product["id"] for product in read_products()}
    stock_ids = set(read_stock())
    if product_ids != stock_ids:
        raise ValueError("produtos.dat e estoque.dat possuem produtos diferentes.")
    read_clients()
    read_orders()


def read_products():
    data = PRODUCTS_FILE.read_bytes()
    if len(data) % PRODUCT_STRUCT.size:
        raise ValueError("produtos.dat contém um registro incompleto.")
    products = []
    for offset in range(0, len(data), PRODUCT_STRUCT.size):
        product_id, name, category, unit, price, market_reference = (
            PRODUCT_STRUCT.unpack_from(data, offset)
        )
        products.append({
            "id": product_id,
            "name": decode_fixed(name),
            "category": decode_fixed(category),
            "unit": decode_fixed(unit),
            "priceCents": price,
            "marketReferenceCents": market_reference,
        })
    return products


def read_stock():
    data = STOCK_FILE.read_bytes()
    if len(data) % STOCK_STRUCT.size:
        raise ValueError("estoque.dat contém um registro incompleto.")
    stock = {}
    for offset in range(0, len(data), STOCK_STRUCT.size):
        product_id, quantity = STOCK_STRUCT.unpack_from(data, offset)
        if product_id in stock or quantity < 0:
            raise ValueError("estoque.dat contém registros inválidos.")
        stock[product_id] = quantity
    return stock


def read_clients():
    data = CLIENTS_FILE.read_bytes()
    if len(data) % CLIENT_STRUCT.size:
        raise ValueError("clientes.dat contém um registro incompleto.")
    clients = []
    for offset in range(0, len(data), CLIENT_STRUCT.size):
        client_id, name, address = CLIENT_STRUCT.unpack_from(data, offset)
        clients.append({
            "id": client_id,
            "name": decode_fixed(name),
            "address": decode_fixed(address),
        })
    return clients


def read_orders():
    try:
        orders = json.loads(ORDERS_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise ValueError(f"pedidos.dat contém JSON inválido: {error}") from error
    if not isinstance(orders, list):
        raise ValueError("pedidos.dat deve conter uma lista de pedidos.")
    return orders


def register_client(name, address, clients=None):
    if not isinstance(name, str) or not isinstance(address, str):
        raise RequestError(400, "Nome e endereço devem ser textos.")
    name = name.strip()
    address = address.strip()
    if not name or not address:
        raise RequestError(400, "Informe o nome e o endereço do cliente.")
    if len(name.encode("utf-8")) >= 100:
        raise RequestError(400, "O nome excede o limite de 99 bytes.")
    if len(address.encode("utf-8")) >= 200:
        raise RequestError(400, "O endereço excede o limite de 199 bytes.")
    current = read_clients() if clients is None else clients
    next_id = max((client["id"] for client in current), default=0) + 1
    if next_id > 2147483647:
        raise RequestError(409, "Não há mais índices disponíveis para clientes.")
    client = {"id": next_id, "name": name, "address": address}
    updated = [*current, client]
    atomic_write(CLIENTS_FILE, encode_clients(updated))
    return client


def next_order_id(orders):
    return max((order["id"] for order in orders), default=200) + 1


def build_order(order_id, client, cart, products_by_id, stock):
    if not isinstance(cart, list) or not cart or len(cart) > 40:
        raise RequestError(400, "O carrinho deve conter de 1 a 40 produtos.")

    product_lines = []
    total_cents = 0
    for entry in cart:
        if not isinstance(entry, dict):
            raise RequestError(400, "Item inválido no carrinho.")
        product_id = entry.get("productId")
        quantity = entry.get("quantityMilli")
        if (
            isinstance(product_id, bool)
            or not isinstance(product_id, int)
            or isinstance(quantity, bool)
            or not isinstance(quantity, int)
            or quantity <= 0
            or quantity > 100000
        ):
            raise RequestError(400, "Produto ou quantidade inválida.")
        product = products_by_id.get(product_id)
        if product is None:
            raise RequestError(400, f"Produto {product_id} não encontrado.")
        if product["unit"] != "kg" and quantity % 1000:
            raise RequestError(400, f"{product['name']} deve ser comprado em unidades inteiras.")
        if stock.get(product_id, 0) < quantity:
            raise RequestError(409, f"Estoque insuficiente para {product['name']}.")

        line_total = (product["priceCents"] * quantity + 500) // 1000
        total_cents += line_total
        product_lines.append({
            "productId": product_id,
            "name": product["name"],
            "unit": product["unit"],
            "quantityMilli": quantity,
            "unitPriceCents": product["priceCents"],
            "lineTotalCents": line_total,
        })
        stock[product_id] -= quantity

    return {
        "id": order_id,
        "clientId": client["id"],
        "customer": client["name"],
        "address": client["address"],
        "items": product_lines,
        "item": ", ".join(
            f"{line['name']} ({format_quantity(line['quantityMilli'], line['unit'])})"
            for line in product_lines
        ),
        "totalCents": total_cents,
        "price": total_cents / 100,
        "status": "received",
        "createdAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "statusChangedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def format_quantity(quantity_milli, unit):
    if unit == "kg":
        return f"{quantity_milli / 1000:g} kg"
    return f"{quantity_milli // 1000} {unit}"


def create_order(client_id, cart):
    if isinstance(client_id, bool) or not isinstance(client_id, int):
        raise RequestError(400, "Cliente inválido.")
    clients = read_clients()
    client = next((entry for entry in clients if entry["id"] == client_id), None)
    if client is None:
        raise RequestError(404, "Cliente não encontrado.")

    products = read_products()
    stock = read_stock()
    orders = read_orders()
    order = build_order(next_order_id(orders), client, cart, {p["id"]: p for p in products}, stock)
    orders.append(order)
    atomic_write_many({
        STOCK_FILE: encode_stock(stock),
        ORDERS_FILE: (json.dumps(orders, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
    })
    return order


def simulate_customers(count):
    if isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= 200:
        raise RequestError(400, "A quantidade de clientes deve ficar entre 1 e 200.")

    clients = read_clients()
    products = read_products()
    products_by_id = {product["id"]: product for product in products}
    stock = read_stock()
    orders = read_orders()
    random_source = random.SystemRandom()
    next_client_id = max((client["id"] for client in clients), default=0) + 1
    next_order = next_order_id(orders)
    simulated_clients = []
    simulated_orders = []
    quantity_choices = (250, 500, 750, 1000, 1500, 2000)

    for index in range(count):
        client = {
            "id": next_client_id + index,
            "name": f"Cliente Simulado {next_client_id + index:04d}",
            "address": f"Rua das Hortaliças, {100 + index}, Curitiba - PR",
        }
        simulated_clients.append(client)
        chosen_products = random_source.sample(products, random_source.randint(2, 5))
        cart = []
        for product in chosen_products:
            if product["unit"] == "kg":
                quantity = random_source.choice(quantity_choices)
            else:
                quantity = random_source.randint(1, 4) * 1000
            cart.append({"productId": product["id"], "quantityMilli": quantity})
        simulated_orders.append(
            build_order(next_order + index, client, cart, products_by_id, stock)
        )

    all_clients = [*clients, *simulated_clients]
    all_orders = [*orders, *simulated_orders]
    atomic_write_many({
        CLIENTS_FILE: encode_clients(all_clients),
        STOCK_FILE: encode_stock(stock),
        ORDERS_FILE: (json.dumps(all_orders, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
    })
    return {"clientsCreated": len(simulated_clients), "ordersCreated": len(simulated_orders)}


def update_order_status(order_id, next_status):
    transitions = {
        "received": {"accepted", "cancelled"},
        "accepted": {"preparing"},
        "preparing": {"ready"},
        "ready": {"courier_assigned"},
        "courier_assigned": {"courier_at_store"},
        "courier_at_store": {"picked_up"},
        "picked_up": {"delivered"},
        "delivered": set(),
        "cancelled": set(),
    }
    if not isinstance(next_status, str) or next_status not in transitions:
        raise RequestError(400, "Status de pedido inválido.")
    orders = read_orders()
    order = next((entry for entry in orders if entry["id"] == order_id), None)
    if order is None:
        raise RequestError(404, "Pedido não encontrado.")
    if next_status not in transitions[order["status"]]:
        raise RequestError(409, "Essa etapa não pode ser aplicada ao estado atual do pedido.")
    order["status"] = next_status
    order["statusChangedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    atomic_write(
        ORDERS_FILE,
        (json.dumps(orders, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
    )
    return order


class StoreHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SOFTWARE_ROOT), **kwargs)

    def send_json(self, status, payload):
        data = (json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json_body(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as error:
            raise RequestError(400, "Tamanho de requisição inválido.") from error
        if length <= 0 or length > 1024 * 1024:
            raise RequestError(400, "Requisição vazia ou maior que 1 MB.")
        try:
            body = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise RequestError(400, "Corpo JSON inválido.") from error
        if not isinstance(body, dict):
            raise RequestError(400, "O corpo JSON deve ser um objeto.")
        return body

    def handle_api(self, operation):
        try:
            with DATA_LOCK:
                self.send_json(200, operation())
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError, UnicodeError) as error:
            self.send_json(500, {"error": f"Falha ao acessar os dados locais: {error}"})

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/":
            self.send_response(302)
            self.send_header("Location", "/loja.html")
            self.end_headers()
            return
        if path == "/api/bootstrap":
            def bootstrap():
                stock = read_stock()
                return {
                    "products": [
                        {**product, "stockMilli": stock.get(product["id"], 0)}
                        for product in read_products()
                    ],
                    "clients": read_clients(),
                    "orders": read_orders(),
                    "pricing": {
                        "quoteDate": QUOTE_DATE,
                        "quoteUrl": QUOTE_URL,
                        "markupPercent": MARKUP_PERCENT,
                    },
                }

            self.handle_api(bootstrap)
            return
        if path.startswith("/api/"):
            self.send_json(404, {"error": "Rota não encontrada."})
            return
        super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path not in {"/api/clients", "/api/orders", "/api/simulations"}:
            self.send_json(404, {"error": "Rota não encontrada."})
            return
        try:
            body = self.read_json_body()
            with DATA_LOCK:
                if path == "/api/clients":
                    result = register_client(body.get("name", ""), body.get("address", ""))
                    self.send_json(201, result)
                elif path == "/api/orders":
                    result = create_order(body.get("clientId"), body.get("items"))
                    self.send_json(201, result)
                else:
                    result = simulate_customers(body.get("count"))
                    self.send_json(201, result)
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError, UnicodeError) as error:
            self.send_json(500, {"error": f"Falha ao gravar os dados locais: {error}"})

    def do_PATCH(self):
        path = urlparse(self.path).path
        prefix = "/api/orders/"
        if not path.startswith(prefix) or not path[len(prefix):].isdigit():
            self.send_json(404, {"error": "Rota não encontrada."})
            return
        try:
            body = self.read_json_body()
            with DATA_LOCK:
                result = update_order_status(int(path[len(prefix):]), body.get("status"))
                self.send_json(200, result)
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError, UnicodeError) as error:
            self.send_json(500, {"error": f"Falha ao atualizar o pedido: {error}"})


def main():
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) == 2 and sys.argv[1] == "--init-data":
        ensure_data_files()
        print("Arquivos locais inicializados: clientes.dat, produtos.dat, estoque.dat e pedidos.dat.")
        return 0
    if len(sys.argv) != 1:
        print(f"Uso: {Path(sys.argv[0]).name} [--init-data]", file=sys.stderr)
        return 2

    ensure_data_files()
    server = ThreadingHTTPServer((HOST, PORT), StoreHandler)
    print(f"Loja local disponível em http://127.0.0.1:{PORT}/loja.html")
    print(f"Painel administrativo em http://127.0.0.1:{PORT}/admin.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
