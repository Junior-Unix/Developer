#ifndef REGISTRO_H
#define REGISTRO_H

#define TAM_NOME 100
#define TAM_ENDERECO 200

typedef struct {
    int indice;
    char nome[TAM_NOME];
    char endereco[TAM_ENDERECO];
} Registro;

#endif
