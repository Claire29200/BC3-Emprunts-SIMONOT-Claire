require('dotenv').config({ quiet: true })
const express = require('express')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const booksrouter = require('./router/books')
const usersRouter = require('./router/users')
const loansRouter = require('./router/loans')
const cors = require('cors')
const path = require('path')
const cookieParser = require('cookie-parser')
const db = require('./services/database')
const { authenticateToken } = require('./middleware/auth')

// Origines autorisées lues dans le .env (avant : une URL de production écrite en dur)
const corsOptions = {
    origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(','),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true, // nécessaire pour envoyer le cookie HttpOnly
    optionsSuccessStatus: 204
}

// Anti brute-force sur la connexion
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.LOGIN_LIMIT) || 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Trop de tentatives, réessayez dans 15 minutes' }
})

const router = express.Router()
router.use(helmet({
    contentSecurityPolicy: {
        directives: {
            "img-src": ["'self'", 'data:', 'https:'], // couvertures hébergées sur des CDN
            "connect-src": ["'self'"],
            "frame-ancestors": ["'none'"]             // anti-clickjacking
        }
    }
}))
router.use(cors(corsOptions))
router.use(express.json({ limit: '20kb' }))
router.use(cookieParser())
router.use('/api/users/login', loginLimiter)
router.use('/api/books', booksrouter)
router.use('/api/users', usersRouter)
router.use('/api/loans', loansRouter)

router.post('/api/logout', (req, res) => {
    // Avant : req.session.destroy() alors qu'il n'y a pas de session => crash
    res.clearCookie('token', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
    res.json({ message: 'Déconnexion réussie' })
})

router.get('/api/session', authenticateToken, (req, res) => {
    res.json({ user: req.user })
})

router.get('/api/statistics', (req, res) => {
    const sql = 'SELECT (SELECT COUNT(*) FROM livres) AS total_books, (SELECT COUNT(*) FROM utilisateurs) AS total_users'
    db.query(sql, (err, result) => {
        if (err) {
            console.error(err)
            return res.status(500).json({ message: 'Erreur serveur' })
        }
        res.json(result[0])
    })
})

router.use(express.static(path.join(__dirname, './webpub')))
router.get('*', (_, res) => {
    res.sendFile(path.join(__dirname, './webpub/index.html'), (err) => {
        // Avant : l'erreur affichait le chemin complet du serveur (fuite d'information)
        if (err) res.status(404).json({ message: 'Page introuvable' })
    })
})

module.exports = router
