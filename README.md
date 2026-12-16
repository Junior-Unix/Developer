# Hortifruti estático

Este projeto agora é servido somente pelo Apache. Não há servidor Python nem
API: a loja e o painel são páginas estáticas de visualização. Cadastro,
catálogo dinâmico, carrinho, pedidos e operações administrativas não funcionam
nesta versão.

## Executar

Na raiz do repositório, inicie o container:

```sh
docker compose up --build
```

Abra <http://127.0.0.1:8080> para a loja ou
<http://127.0.0.1:8080/admin.html> para o painel. O Apache é o único serviço e
a única porta publicada. Encerre com `Ctrl+C` ou execute `docker compose down`.
Para trocar a porta local:

```sh
APACHE_PORT=8081 docker compose up --build
```

Os arquivos de dados `.dat` já existentes foram preservados localmente em
`dados/` e continuam ignorados pelo Git; não são usados pelo site estático nem
enviados ao GitHub.
