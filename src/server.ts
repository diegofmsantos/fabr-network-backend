import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import path from 'path'
import { mainRouter } from './routes/main'

const server = express()

const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
    'https://fabr-network-admin.vercel.app',
    'https://fabrnetwork.com.br',
    'https://www.fabrnetwork.com.br',
    'https://fabr-network-backend.vercel.app',
]

// Prévias da Vercel do frontend (branches/commits), só do projeto da própria conta
const previewFrontend = /^https:\/\/fabr-network-frontend-[a-z0-9-]+-diego-santos-projects-b0e374ba\.vercel\.app$/

server.use(helmet())

server.use(cors({
    origin: function (origin, callback) {
        if (!origin) {
            return callback(null, true)
        }

        if (allowedOrigins.indexOf(origin) !== -1 || previewFrontend.test(origin)) {
            callback(null, true)
        } else {
            callback(new Error(`Origin ${origin} not allowed by CORS`))
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}))

server.use(express.json({ limit: '50mb' }))
server.use(express.urlencoded({ extended: true, limit: '50mb' }))
server.use(express.static(path.join(__dirname, '../public')))

server.use('/api', mainRouter)

const port = process.env.PORT || 5000

server.listen(port, () => {
    console.log(`🚀 Servidor rodando em: http://localhost:${port}`)
    console.log(`📊 API disponível em: http://localhost:${port}/api`)
    console.log(`🌍 Ambiente: ${process.env.NODE_ENV || 'development'}`)
})