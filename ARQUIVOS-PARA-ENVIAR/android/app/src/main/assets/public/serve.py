#!/usr/bin/env python3
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os

root = Path(__file__).resolve().parent
os.chdir(root)
port = int(os.environ.get("PORT", "8080"))
print(f"Vértice Local disponível em http://localhost:{port}")
print("Para instalação real no celular, publique esta pasta em um domínio HTTPS.")
ThreadingHTTPServer(("0.0.0.0", port), SimpleHTTPRequestHandler).serve_forever()
