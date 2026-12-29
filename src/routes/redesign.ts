// Rotas de leitura do redesign 2027: histórico (2009–2024), times históricos, mercado e loja.
// Só leitura (GET); os dados são carregados por script.
import express from 'express'
import { Prisma } from '@prisma/client'
import { cacheControlLeitura } from '../middleware/cache'
import { prisma } from '../libs/prisma'

export const historicoRouter = express.Router()
export const mercadoRouter = express.Router()
export const lojaRouter = express.Router()

// histórico muda raramente: 10 min de cache no CDN
historicoRouter.use(cacheControlLeitura(600))
mercadoRouter.use(cacheControlLeitura(120))
lojaRouter.use(cacheControlLeitura(300))

// Índice das edições: [{ ano, competicoes: [{ competicao, slug, titulo, numTimes, campeao, vice }] }]
historicoRouter.get('/', async (_req, res) => {
    try {
        const eds = await prisma.historicoEdicao.findMany({
            select: { ano: true, competicao: true, slug: true, ordem: true, titulo: true, numTimes: true, campeao: true, vice: true },
            orderBy: [{ ano: 'desc' }, { ordem: 'asc' }],
        })
        const porAno = new Map<string, typeof eds>()
        eds.forEach(e => porAno.set(e.ano, [...(porAno.get(e.ano) || []), e]))
        res.json([...porAno.entries()].map(([ano, competicoes]) => ({ ano, competicoes })))
    } catch (e) {
        console.error('Erro ao listar histórico:', e)
        res.status(500).json({ error: 'Erro ao listar histórico' })
    }
})

// Todas as edições completas (para rankings de História/Rating, Títulos e Compare)
historicoRouter.get('/completo', async (_req, res) => {
    try {
        const eds = await prisma.historicoEdicao.findMany({ orderBy: [{ ano: 'asc' }, { ordem: 'asc' }] })
        res.json(eds)
    } catch (e) {
        console.error('Erro ao buscar histórico completo:', e)
        res.status(500).json({ error: 'Erro ao buscar histórico' })
    }
})

// Times de outras épocas (nome da época → nome atual, logo, capacete, cor)
historicoRouter.get('/times', async (_req, res) => {
    try {
        res.json(await prisma.timeHistorico.findMany({ orderBy: { nome: 'asc' } }))
    } catch (e) {
        console.error('Erro ao buscar times históricos:', e)
        res.status(500).json({ error: 'Erro ao buscar times históricos' })
    }
})

historicoRouter.get('/:ano/:slug', async (req, res) => {
    try {
        const ed = await prisma.historicoEdicao.findUnique({ where: { ano_slug: { ano: req.params.ano, slug: req.params.slug } } })
        if (!ed) {
            res.status(404).json({ error: 'Edição não encontrada' })
            return
        }
        res.json(ed)
    } catch (e) {
        console.error('Erro ao buscar edição:', e)
        res.status(500).json({ error: 'Erro ao buscar edição' })
    }
})

// Mercado: temporadas com movimentações e itens de uma temporada
mercadoRouter.get('/', async (_req, res) => {
    try {
        const g = await prisma.transferencia.groupBy({ by: ['temporada'], _count: true, orderBy: { temporada: 'desc' } })
        res.json(g.map(x => ({ temporada: x.temporada, total: x._count })))
    } catch (e) {
        console.error('Erro ao listar mercado:', e)
        res.status(500).json({ error: 'Erro ao listar mercado' })
    }
})

mercadoRouter.get('/:temporada', async (req, res) => {
    try {
        res.json(await prisma.transferencia.findMany({ where: { temporada: req.params.temporada }, orderBy: { ordem: 'asc' } }))
    } catch (e) {
        console.error('Erro ao buscar mercado:', e)
        res.status(500).json({ error: 'Erro ao buscar mercado' })
    }
})

// Loja
lojaRouter.get('/', async (_req, res) => {
    try {
        res.json(await prisma.produto.findMany({ where: { ativo: true }, orderBy: { ordem: 'asc' } }))
    } catch (e) {
        console.error('Erro ao listar produtos:', e)
        res.status(500).json({ error: 'Erro ao listar produtos' })
    }
})

lojaRouter.get('/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id)
        const p = isNaN(id) ? null : await prisma.produto.findUnique({ where: { id } })
        if (!p || !p.ativo) {
            res.status(404).json({ error: 'Produto não encontrado' })
            return
        }
        res.json(p)
    } catch (e) {
        console.error('Erro ao buscar produto:', e)
        res.status(500).json({ error: 'Erro ao buscar produto' })
    }
})

// Vídeos dos jogos de uma temporada: compacto (melhores momentos) e vídeo do jogo
export const videosRouter = express.Router()
videosRouter.use(cacheControlLeitura(120))
videosRouter.get('/:temporada', async (req, res) => {
    try {
        const divisao = String(req.query.divisao || 'D1').toUpperCase()
        const jogos = await prisma.jogo.findMany({
            where: { campeonato: { temporada: req.params.temporada, divisao, isSuperliga: true } },
            select: { id: true, videoUrl: true, detalhes: true },
        })
        res.json(jogos.map(j => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const d = j.detalhes as any
            return { id: j.id, compacto: d?.compacto ?? null, videoUrl: j.videoUrl, temEstatisticas: !!d }
        }))
    } catch (e) {
        console.error('Erro ao buscar vídeos:', e)
        res.status(500).json({ error: 'Erro ao buscar vídeos' })
    }
})

// Estatísticas somadas da temporada, por jogador e por time, no formato dos box scores
// ("Passe|JDS", "Corrida|CAR"...): base dos rankings. 2026 soma Jogo.detalhes.box
// (fase=regular → só temporada regular); temporadas sem box usam JogadorTime.estatisticas.
type Soma = { nome: string; time: string; s: Record<string, number>; l: Record<string, number> }
const MAPA_STATS: [string, string, string][] = [
    ['passe', 'passes_completos', 'Passe|COMP'], ['passe', 'passes_tentados', 'Passe|ATT'], ['passe', 'jardas_de_passe', 'Passe|JDS'],
    ['passe', 'td_passados', 'Passe|TDS'], ['passe', 'interceptacoes_sofridas', 'Passe|INT'], ['passe', 'sacks_sofridos', 'Passe|SCK'], ['passe', 'fumble_de_passador', 'Passe|FUM'],
    ['corrida', 'corridas', 'Corrida|CAR'], ['corrida', 'jardas_corridas', 'Corrida|JDS'], ['corrida', 'tds_corridos', 'Corrida|TDS'], ['corrida', 'fumble_de_corredor', 'Corrida|FUM'],
    ['recepcao', 'recepcoes', 'Recepção|REC'], ['recepcao', 'alvo', 'Recepção|TGT'], ['recepcao', 'jardas_recebidas', 'Recepção|JDS'], ['recepcao', 'tds_recebidos', 'Recepção|TDS'],
    ['retorno', 'retornos', 'Retorno|RET'], ['retorno', 'jardas_retornadas', 'Retorno|JDS'], ['retorno', 'td_retornados', 'Retorno|TDS'],
    ['defesa', 'tackles_totais', 'Defesa|TCK'], ['defesa', 'tackles_for_loss', 'Defesa|TFL'], ['defesa', 'sacks_forcado', 'Defesa|SCK'], ['defesa', 'fumble_forcado', 'Defesa|FUMF'],
    ['defesa', 'interceptacao_forcada', 'Defesa|INT'], ['defesa', 'passe_desviado', 'Defesa|PBU'], ['defesa', 'td_defensivo', 'Defesa|TD'], ['defesa', 'safety', 'Defesa|SFT'],
    ['kicker', 'xp_bons', 'Chute|XP BOM'], ['kicker', 'tentativas_de_xp', 'Chute|XP TEN'], ['kicker', 'fg_bons', 'Chute|FG BOM'], ['kicker', 'tentativas_de_fg', 'Chute|FG TEN'],
    ['punter', 'punts', 'Punt|PNT'], ['punter', 'jardas_de_punt', 'Punt|JDS'],
]
const cacheBox = new Map<string, { em: number; dados: unknown }>()
export const boxRouter = express.Router()
boxRouter.use(cacheControlLeitura(120))
// jogos de um atleta: as linhas dele nos box scores (casa pelo nome; sem nome no box, pelo número da camisa no mesmo time)
boxRouter.get('/:temporada/jogador', async (req, res) => {
    try {
        const temporada = req.params.temporada
        const divisao = String(req.query.divisao || 'D1').toUpperCase()
        const nome = String(req.query.nome || '')
        let time = String(req.query.time || ''), numero = String(req.query.numero || '')
        if (!nome) { res.status(400).json({ error: 'nome obrigatório' }); return }
        const jogos = await prisma.jogo.findMany({
            where: { campeonato: { temporada, divisao, isSuperliga: true }, NOT: { detalhes: { equals: Prisma.DbNull } } },
            select: { id: true, dataJogo: true, placarCasa: true, placarVisitante: true, detalhes: true,
                timeCasa: { select: { nome: true, sigla: true, logo: true } }, timeVisitante: { select: { nome: true, sigla: true, logo: true } } },
            orderBy: { dataJogo: 'desc' },
        })
        const logs: Record<string, { cols: string[]; linhas: unknown[] }> = {}
        const varre = (semNome: boolean) => jogos.forEach((j) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const box = ((j.detalhes as any)?.box ?? []) as [string, unknown, [string, string[], string[][]][]][]
            box.forEach(([tb, , secoes]) => secoes.forEach(([sec, cols, rows]) => rows.forEach((r) => {
                if (semNome ? !(r[1] === '' && numero && String(r[0]) === numero && tb === time) : r[1] !== nome) return
                time = time || tb; numero = numero || String(r[0])
                const casa = j.timeCasa?.nome === tb, op = casa ? j.timeVisitante : j.timeCasa
                const L = (logs[sec] = logs[sec] || { cols, linhas: [] })
                L.linhas.push({ id: j.id, data: j.dataJogo, casa, adversario: op, placarCasa: j.placarCasa, placarVisitante: j.placarVisitante, vals: r.slice(2) })
            })))
        })
        varre(false)
        varre(true)
        res.json({ time, numero, secoes: Object.entries(logs).map(([sec, v]) => ({ sec, ...v })) })
    } catch (e) {
        console.error('Erro ao buscar jogos do atleta:', e)
        res.status(500).json({ error: 'Erro ao buscar jogos do atleta' })
    }
})

boxRouter.get('/:temporada', async (req, res) => {
    try {
        const temporada = req.params.temporada
        const divisao = String(req.query.divisao || 'D1').toUpperCase()
        const soReg = req.query.fase === 'regular'
        const chave = `${temporada}|${divisao}|${soReg}`
        const c = cacheBox.get(chave)
        if (c && Date.now() - c.em < 120000) { res.json(c.dados); return }

        const P: Record<string, Soma> = {}, T: Record<string, Soma> = {}
        const num = (v: unknown) => { const s = String(v).replace('%', '').replace(',', '.'); return /^-?\d{1,3}(\.\d{3})+$/.test(s) ? parseFloat(s.replace(/\./g, '')) : parseFloat(s) }
        const add = (m: Record<string, Soma>, k: string, nome: string, time: string, chaveStat: string, v: number, lng = false) => {
            const o = (m[k] = m[k] || { nome, time, s: {}, l: {} })
            if (lng) { const cat = chaveStat.split('|')[0]; o.l[cat] = Math.max(o.l[cat] || 0, v); return }
            o.s[chaveStat] = (o.s[chaveStat] || 0) + v
        }
        const jogos = await prisma.jogo.findMany({
            where: { campeonato: { temporada, divisao, isSuperliga: true }, NOT: { detalhes: { equals: Prisma.DbNull } }, ...(soReg ? { fase: 'TEMPORADA REGULAR' } : {}) },
            select: { detalhes: true },
        })
        if (jogos.length) {
            for (const j of jogos) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const box = ((j.detalhes as any)?.box ?? []) as [string, unknown, [string, string[], string[][]][]][]
                box.forEach(([time, , secoes]) => secoes.forEach(([sec, cols, rows]) => {
                    if (sec === 'Kickoff') return
                    rows.forEach((r) => {
                        if (/total/i.test(String(r[0]) + String(r[1]))) return
                        cols.forEach((col, i) => {
                            const v = num(r[i + 2]); if (isNaN(v)) return
                            const lng = col === 'LNG'
                            add(T, time, '', time, `${sec}|${col}`, v, lng)
                            if (r[1]) add(P, `${r[1]}|${time}`, r[1], time, `${sec}|${col}`, v, lng)
                        })
                    })
                }))
            }
        } else {
            const jts = await prisma.jogadorTime.findMany({
                where: { temporada, time: { divisao } },
                select: { estatisticas: true, jogador: { select: { nome: true } }, time: { select: { nome: true } } },
            })
            for (const jt of jts) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const e = (jt.estatisticas ?? {}) as any
                MAPA_STATS.forEach(([g, campo, k]) => {
                    const v = Number(e?.[g]?.[campo] ?? 0); if (!v) return
                    add(T, jt.time.nome, '', jt.time.nome, k, v)
                    add(P, `${jt.jogador.nome}|${jt.time.nome}`, jt.jogador.nome, jt.time.nome, k, v)
                })
                const lng = Number(e?.kicker?.fg_mais_longo ?? 0)
                if (lng) { add(T, jt.time.nome, '', jt.time.nome, 'Chute|LNG', lng, true); add(P, `${jt.jogador.nome}|${jt.time.nome}`, jt.jogador.nome, jt.time.nome, 'Chute|LNG', lng, true) }
            }
        }
        const dados = { fonte: jogos.length ? 'box' : 'jogadores', jogos: jogos.length, jogadores: Object.values(P), times: Object.values(T) }
        cacheBox.set(chave, { em: Date.now(), dados })
        res.json(dados)
    } catch (e) {
        console.error('Erro ao somar box scores:', e)
        res.status(500).json({ error: 'Erro ao somar estatísticas' })
    }
})
