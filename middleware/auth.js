const jwt = require('jsonwebtoken')

const JWT_SECRET = process.env.JWT_SECRET
if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET manquant ou trop court dans le fichier .env')
}

// Vérifie le JWT stocké dans le cookie HttpOnly et place l'utilisateur dans req.user
function authenticateToken(req, res, next) {
    const token = req.cookies?.token
    if (!token) return res.status(401).json({ message: 'Authentification requise' })

    jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, (err, user) => {
        if (err) return res.status(401).json({ message: 'Session invalide ou expirée' })
        req.user = user
        next()
    })
}

// Contrôle d'accès par rôle (utilisateur / gestionnaire / admin)
const requireRole = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
        return res.status(403).json({ message: 'Accès interdit' })
    }
    next()
}

module.exports = { authenticateToken, requireRole, JWT_SECRET }
