#include <errno.h>
#include <stdio.h>
#include <string.h>

#include "registro.h"

static const char *arquivo_da_tabela(const char *tabela) {
    if (strcmp(tabela, "loja") == 0) {
        return "loja.dat";
    }
    if (strcmp(tabela, "cliente") == 0 || strcmp(tabela, "clientes") == 0) {
        return "clientes.dat";
    }
    if (strcmp(tabela, "transporte") == 0) {
        return "transporte.dat";
    }
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc != 3 ||
        (strcmp(argv[2], "-n") != 0 && strcmp(argv[2], "-e") != 0)) {
        fprintf(stderr,
                "Uso: %s <loja|cliente|clientes|transporte> <-n|-e>\n"
                "  -n  mostra somente os nomes\n"
                "  -e  mostra somente os enderecos\n",
                argv[0]);
        return 1;
    }

    const char *nome_arquivo = arquivo_da_tabela(argv[1]);
    if (nome_arquivo == NULL) {
        fprintf(stderr, "Tabela invalida: %s\n", argv[1]);
        return 1;
    }

    FILE *arquivo = fopen(nome_arquivo, "rb");
    if (arquivo == NULL && errno == ENOENT &&
        (strcmp(argv[1], "cliente") == 0 || strcmp(argv[1], "clientes") == 0)) {
        arquivo = fopen("cliente.dat", "rb");
        if (arquivo != NULL) {
            nome_arquivo = "cliente.dat";
        }
    }
    if (arquivo == NULL) {
        if (errno == ENOENT) {
            fprintf(stderr, "Arquivo %s nao encontrado.\n", nome_arquivo);
        } else {
            perror(nome_arquivo);
        }
        return 1;
    }

    Registro registro;
    int encontrou = 0;
    while (fread(&registro, sizeof(registro), 1, arquivo) == 1) {
        puts(strcmp(argv[2], "-n") == 0 ? registro.nome : registro.endereco);
        encontrou = 1;
    }

    if (ferror(arquivo)) {
        perror("Erro ao ler o arquivo de dados");
        fclose(arquivo);
        return 1;
    }
    if (fclose(arquivo) != 0) {
        perror("Erro ao fechar o arquivo de dados");
        return 1;
    }
    if (!encontrou) {
        fprintf(stderr, "Nenhum registro em %s.\n", nome_arquivo);
    }

    return 0;
}
