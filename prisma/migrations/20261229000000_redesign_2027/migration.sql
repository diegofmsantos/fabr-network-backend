-- AlterTable
ALTER TABLE "Jogo" ADD COLUMN     "detalhes" JSONB;

-- CreateTable
CREATE TABLE "HistoricoEdicao" (
    "id" SERIAL NOT NULL,
    "ano" TEXT NOT NULL,
    "competicao" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "titulo" TEXT NOT NULL,
    "numTimes" INTEGER NOT NULL,
    "campeao" TEXT,
    "vice" TEXT,
    "classificacao" JSONB NOT NULL,
    "etapas" JSONB NOT NULL,

    CONSTRAINT "HistoricoEdicao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeHistorico" (
    "nome" TEXT NOT NULL,
    "nomeAtual" TEXT NOT NULL,
    "logo" TEXT,
    "capacete" TEXT,
    "cor" TEXT,

    CONSTRAINT "TimeHistorico_pkey" PRIMARY KEY ("nome")
);

-- CreateTable
CREATE TABLE "Transferencia" (
    "id" SERIAL NOT NULL,
    "temporada" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "posicao" TEXT NOT NULL,
    "timeSigla" TEXT,
    "clube" TEXT,
    "pais" TEXT,
    "situacao" TEXT NOT NULL,
    "origemSigla" TEXT,
    "origemClube" TEXT,
    "origemPais" TEXT,
    "permanece" BOOLEAN NOT NULL DEFAULT false,
    "imagem" TEXT NOT NULL,
    "instagram" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Transferencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Produto" (
    "id" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "cor" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'Camisa',
    "preco" DOUBLE PRECISION NOT NULL,
    "imagens" JSONB NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Produto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HistoricoEdicao_ano_idx" ON "HistoricoEdicao"("ano");

-- CreateIndex
CREATE UNIQUE INDEX "HistoricoEdicao_ano_slug_key" ON "HistoricoEdicao"("ano", "slug");

-- CreateIndex
CREATE INDEX "Transferencia_temporada_ordem_idx" ON "Transferencia"("temporada", "ordem");
