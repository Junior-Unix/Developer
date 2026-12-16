FROM python:3.12-slim-trixie

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/data \
    HOST=0.0.0.0 \
    PORT=8000

WORKDIR /app
COPY software/ /app/software/
COPY servidor-teste-python/ /app/servidor-teste-python/

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD python3 -c "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/api/bootstrap', timeout=2).read()" || exit 1

CMD ["python3", "servidor-teste-python/server.py"]
