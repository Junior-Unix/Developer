# Hortifruti local

Este repositório separa os arquivos do software do servidor Python, que pode
ser executado diretamente ou em um container Docker:

- `software/`: páginas, estilos, JavaScript e fontes C.
- `servidor-teste-python/`: servidor local, simulador de compras e dados
  gerados durante a execução. Os arquivos `.dat` não são enviados ao GitHub.

## Executar

### Com Docker (recomendado)

Na raiz do repositório:

```sh
docker compose up --build
```

O container `hortifruti` roda o software da loja em Debian 13 Trixie com Python.
O Apache serve a loja diretamente em <http://127.0.0.1:8080> (ou
<http://127.0.0.1:8080/loja.html>) e o painel em
<http://127.0.0.1:8080/admin.html>, encaminhando as chamadas da API ao
container Debian. Apenas o Apache publica uma porta no host; o backend fica
acessível somente na rede privada do Compose. O Apache encontra o backend pelo
nome do serviço e porta (`hortifruti:8000`), sem IP fixo. Os dados persistem em
`servidor-teste-python/` ao parar os containers com `Ctrl+C`.

Para mudar a porta web, por exemplo para `8081`:

```sh
APACHE_PORT=8081 docker compose up --build
```

O simulador usa o Apache na porta `8080` por padrão. Se alterar a porta:

```sh
HORTIFRUTI_URL=http://127.0.0.1:8081 python3 servidor-teste-python/simular_compras.py 25
```

Para executar em segundo plano, use `docker compose up --build -d`; para
encerrar, `docker compose down`.

### Sem Docker

Como alternativa, na raiz do repositório inicie o servidor diretamente:

```sh
python3 servidor-teste-python/server.py
```

Abra <http://127.0.0.1:8000/loja.html> para comprar ou
<http://127.0.0.1:8000/admin.html> para acompanhar pedidos. O servidor usa
somente a biblioteca padrão do Python e atende apenas neste computador.
Os dados são criados na primeira inicialização. Para inicializá-los sem
iniciar o servidor:

```sh
python3 servidor-teste-python/server.py --init-data
```

Para simular de 1 a 200 clientes e pedidos, com o servidor ativo:

```sh
python3 servidor-teste-python/simular_compras.py 25
```

Ao executar o servidor Python diretamente em vez de usar Docker, o simulador
deve apontar para `http://127.0.0.1:8000`, por exemplo com
`HORTIFRUTI_URL=http://127.0.0.1:8000`.

## Ferramentas C

Os programas C de cadastro e consulta usam os arquivos de dados do servidor.
Execute-os com o diretório de trabalho em `servidor-teste-python/`:

```sh
cd servidor-teste-python
clang ../software/lojas.c -o lojas
./lojas
clang ../software/mostrar.c -o mostrar
./mostrar clientes -n
./mostrar clientes -e
```

`clientes.dat` contém registros binários compatíveis com `registro.h`
(int de 4 bytes, nome de 100 bytes e endereço de 200 bytes; 304 bytes por
cliente). Os outros arquivos de dados também são locais e ficam na pasta do
servidor.

## Preços

O catálogo inicial contém 37 produtos. As cotações atacadistas de referência
foram consultadas na coluna “Do Dia” do boletim oficial da CEASA Curitiba de
14/12/2026:

<https://www.ceasa.pr.gov.br/sites/ceasa/files/documento/2026-12/cotacaopdf14122026.pdf>

Os preços são demonstrativos: cotação por embalagem convertida para unidade de
venda, mais 40%. Maçãs, bananas, laranjas e alface vendidos por unidade usam
peso médio estimado. Ajuste preços, margem e estoque antes de uma operação
real; cotações de atacado não substituem preços de varejo.

## Backup

Pare o servidor antes de copiar ou editar os arquivos `.dat`. Faça cópias de
`clientes.dat`, `produtos.dat`, `estoque.dat` e `pedidos.dat` antes de
alterações manuais. Se existir `cliente.dat` legado e `clientes.dat` ainda não
existir, o servidor ou o programa `lojas.c` migra os registros para o nome
plural.
