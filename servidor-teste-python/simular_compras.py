#!/usr/bin/env python3
"""Create a requested number of random customer purchases through the local API."""

import argparse
import json
import os
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def main():
    parser = argparse.ArgumentParser(
        description="Simula cadastros, carrinhos aleatórios e pedidos de hortifruti."
    )
    parser.add_argument("quantidade", type=int, help="número de clientes (1 a 200)")
    args = parser.parse_args()
    if not 1 <= args.quantidade <= 200:
        parser.error("a quantidade deve ficar entre 1 e 200")

    base_url = os.environ.get("HORTIFRUTI_URL", "http://127.0.0.1:8000").rstrip("/")
    request = Request(
        f"{base_url}/api/simulations",
        data=json.dumps({"count": args.quantidade}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
    except HTTPError as error:
        try:
            details = json.load(error)
            message = details.get("error", str(error))
        except (json.JSONDecodeError, UnicodeDecodeError):
            message = str(error)
        print(f"Simulação não concluída: {message}", file=sys.stderr)
        return 1
    except URLError as error:
        print(
            f"Não foi possível conectar à loja local: {error.reason}. "
            "Inicie primeiro o servidor com python3 servidor-teste-python/server.py.",
            file=sys.stderr,
        )
        return 1

    print(
        f"Concluído: {result['clientsCreated']} clientes cadastrados e "
        f"{result['ordersCreated']} pedidos enviados ao painel."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
