#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <limits.h>

#include "registro.h"

#define ARQUIVO_DADOS "loja.dat"
#define ARQUIVO_CLIENTES "clientes.dat"
#define ARQUIVO_CLIENTES_LEGADO "cliente.dat"

static int ler_texto(const char *prompt, char *destino, size_t tamanho) {
    printf("%s", prompt);
    if (fgets(destino, (int)tamanho, stdin) == NULL) {
        return 0;
    }

    size_t comprimento = strcspn(destino, "\n");
    if (destino[comprimento] == '\n') {
        destino[comprimento] = '\0';
    } else {
        int caractere;
        while ((caractere = getchar()) != '\n' && caractere != EOF) {
        }
    }
    return 1;
}

static int proximo_indice(const char *nome_arquivo, int *indice) {
    FILE *arquivo = fopen(nome_arquivo, "rb");
    Registro registro;
    int maior_indice = 0;

    if (arquivo == NULL) {
        if (errno == ENOENT) {
            *indice = 1;
            return 1;
        }
        perror(nome_arquivo);
        return 0;
    }

    while (fread(&registro, sizeof(registro), 1, arquivo) == 1) {
        if (registro.indice > maior_indice) {
            maior_indice = registro.indice;
        }
    }
    if (ferror(arquivo)) {
        perror("Erro ao ler arquivo de dados");
        fclose(arquivo);
        return 0;
    }
    fclose(arquivo);
    if (maior_indice == INT_MAX) {
        fputs("Nao ha mais indices disponiveis.\n", stderr);
        return 0;
    }
    *indice = maior_indice + 1;
    return 1;
}

static int migrar_clientes_legado(void) {
    FILE *arquivo = fopen(ARQUIVO_CLIENTES, "rb");
    if (arquivo != NULL) {
        fclose(arquivo);
        return 1;
    }
    if (errno != ENOENT) {
        perror(ARQUIVO_CLIENTES);
        return 0;
    }

    FILE *legado = fopen(ARQUIVO_CLIENTES_LEGADO, "rb");
    if (legado == NULL) {
        if (errno == ENOENT) {
            return 1;
        }
        perror(ARQUIVO_CLIENTES_LEGADO);
        return 0;
    }

    if (fseek(legado, 0, SEEK_END) != 0) {
        perror("Erro ao verificar clientes legados");
        fclose(legado);
        return 0;
    }
    long tamanho = ftell(legado);
    if (tamanho < 0 || tamanho % (long)sizeof(Registro) != 0 ||
        fseek(legado, 0, SEEK_SET) != 0) {
        fputs("cliente.dat contem um registro incompleto ou ilegivel.\n", stderr);
        fclose(legado);
        return 0;
    }

    FILE *atual = fopen(ARQUIVO_CLIENTES, "wb");
    if (atual == NULL) {
        perror(ARQUIVO_CLIENTES);
        fclose(legado);
        return 0;
    }

    unsigned char buffer[sizeof(Registro) * 64];
    size_t lidos;
    int sucesso = 1;
    while ((lidos = fread(buffer, 1, sizeof(buffer), legado)) > 0) {
        if (fwrite(buffer, 1, lidos, atual) != lidos) {
            perror("Erro ao migrar clientes");
            sucesso = 0;
            break;
        }
    }
    if (ferror(legado)) {
        perror("Erro ao ler clientes legados");
        sucesso = 0;
    }
    if (fclose(legado) != 0) {
        perror("Erro ao fechar clientes legados");
        sucesso = 0;
    }
    if (fclose(atual) != 0) {
        perror("Erro ao fechar clientes migrados");
        sucesso = 0;
    }
    if (!sucesso) {
        remove(ARQUIVO_CLIENTES);
        return 0;
    }

    puts("Clientes de cliente.dat migrados para clientes.dat.");
    return 1;
}

static void cadastrar_registro(const char *nome_arquivo, const char *tipo,
                               const char *mensagem_sucesso) {
    Registro registro = {0};
    if (!proximo_indice(nome_arquivo, &registro.indice)) {
        return;
    }

    if (!ler_texto("Nome: ", registro.nome, sizeof(registro.nome)) ||
        !ler_texto("Endereco: ", registro.endereco, sizeof(registro.endereco))) {
        puts("\nEntrada encerrada; cadastro cancelado.");
        return;
    }

    if (registro.nome[0] == '\0') {
        printf("O nome do %s nao pode ficar vazio.\n", tipo);
        return;
    }

    FILE *arquivo = fopen(nome_arquivo, "ab");
    if (arquivo == NULL) {
        perror(nome_arquivo);
        return;
    }

    if (fwrite(&registro, sizeof(registro), 1, arquivo) != 1) {
        perror("Erro ao gravar registro");
        fclose(arquivo);
        return;
    }
    if (fclose(arquivo) != 0) {
        perror("Erro ao fechar arquivo de dados");
        return;
    }

    printf("%s com indice %d.\n", mensagem_sucesso, registro.indice);
}

static void cadastrar_loja(void) {
    cadastrar_registro(ARQUIVO_DADOS, "loja", "Loja cadastrada");
}

static void cadastrar_cliente(void) {
    cadastrar_registro(ARQUIVO_CLIENTES, "cliente", "Cliente cadastrado");
}

static void listar_registros(const char *nome_arquivo, const char *tipo) {
    FILE *arquivo = fopen(nome_arquivo, "rb");
    Registro registro;
    int encontrou = 0;

    if (arquivo == NULL) {
        if (errno == ENOENT) {
            printf("Ainda nao ha registros de %s cadastrados.\n", tipo);
        } else {
            perror(nome_arquivo);
        }
        return;
    }

    printf("\n--- Registros de %s ---\n", tipo);
    while (fread(&registro, sizeof(registro), 1, arquivo) == 1) {
        printf("Indice: %d | Nome: %s | Endereco: %s\n",
               registro.indice, registro.nome, registro.endereco);
        encontrou = 1;
    }

    if (ferror(arquivo)) {
        perror("Erro ao ler arquivo de dados");
    } else if (!encontrou) {
        printf("Ainda nao ha registros de %s cadastrados.\n", tipo);
    }
    fclose(arquivo);
}

static void listar_lojas(void) {
    listar_registros(ARQUIVO_DADOS, "lojas");
}

static void listar_clientes(void) {
    listar_registros(ARQUIVO_CLIENTES, "clientes");
}

int main(void) {
    char opcao[16];

    if (!migrar_clientes_legado()) {
        return 1;
    }

    for (;;) {
        puts("\n=== Cadastro de lojas e clientes ===");
        puts("1 - Cadastrar loja");
        puts("2 - Listar lojas");
        puts("3 - Cadastrar cliente");
        puts("4 - Listar clientes");
        puts("0 - Sair");
        if (!ler_texto("Opcao: ", opcao, sizeof(opcao))) {
            putchar('\n');
            break;
        }

        if (strcmp(opcao, "1") == 0) {
            cadastrar_loja();
        } else if (strcmp(opcao, "2") == 0) {
            listar_lojas();
        } else if (strcmp(opcao, "3") == 0) {
            cadastrar_cliente();
        } else if (strcmp(opcao, "4") == 0) {
            listar_clientes();
        } else if (strcmp(opcao, "0") == 0) {
            break;
        } else {
            puts("Opcao invalida.");
        }
    }

    return 0;
}
