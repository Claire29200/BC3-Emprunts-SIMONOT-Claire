const express = require('express')
const router = express.Router()
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const db = require('./../services/database')
const { authenticateToken, requireRole, JWT_SECRET } = require('./../middleware/auth')

// Colonnes publiques : le hash du mot de passe ne sort jamais de la base
const PUBLIC_FIELDS = 'id, nom, prenom, email, date_inscription, role'
const ROLES = ['utilisateur', 'gestionnaire', 'admin']

const serverError = (res, err) => {
    console.error('[users]', err) // détail dans les logs serveur uniquement
    res.status(500).json({ message: 'Erreur serveur' })
}

router
.get('/', authenticateToken, requireRole('admin'), (_, res) => {
    db.query(`SELECT ${PUBLIC_FIELDS} FROM utilisateurs`, (err, results) => {
        if (err) return serverError(res, err)
        res.json(results)
    })
})

.post('/register', async (req, res) => {
    const { name, prenom, email, password } = req.body || {}
    if (![name, prenom, email, password].every(v => typeof v === 'string' && v.trim())) {
        return res.status(400).json({ message: 'Champs manquants' })
    }
    if (password.length < 8) return res.status(400).json({ message: 'Mot de passe trop court (8 caractères minimum)' })
    try {
        const hashedPassword = await bcrypt.hash(password, 12)
        // FAILLE 1 corrigée : le rôle n'est plus lu dans la requête (avant : on pouvait s'inscrire "admin")
        const sql = 'INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role) VALUES (?, ?, ?, ?, ?)'
        db.query(sql, [name, prenom, email, hashedPassword, 'utilisateur'], (err) => {
            if (err) return serverError(res, err)
            res.status(201).json({ message: 'Utilisateur enregistré' })
        })
    } catch (err) {
        serverError(res, err)
    }
})

.post('/login', (req, res) => {
    const { email, password } = req.body || {}
    if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Identifiants invalides' })
    }
    db.query('SELECT * FROM utilisateurs WHERE email = ?', [email], async (err, results) => {
        if (err) return serverError(res, err)
        const user = results[0]
        const isMatch = user ? await bcrypt.compare(password, user.mot_de_passe) : false
        // FAILLE 2 corrigée : message unique, on ne révèle plus si l'email existe
        if (!isMatch) return res.status(401).json({ message: 'Identifiants invalides' })

        const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '2h' })
        res.cookie('token', token, {
            httpOnly: true,                                // inaccessible au JavaScript (vol par XSS)
            secure: process.env.NODE_ENV === 'production', // HTTPS obligatoire en production
            sameSite: 'lax',                               // non envoyé sur un POST venant d'un autre site (CSRF)
            maxAge: 2 * 60 * 60 * 1000
        })
        // Le token reste dans le cookie HttpOnly : on ne le renvoie plus dans le corps
        res.json({ id: user.id, email: user.email, role: user.role })
    })
})

// FAILLE 3 corrigée : déclarée AVANT '/:id', sinon "user-role" était pris pour un id
.get('/user-role', authenticateToken, (req, res) => {
    res.json({ role: req.user.role })
})

.get('/:id', authenticateToken, (req, res) => {
    const id = Number(req.params.id)
    // FAILLE 4 corrigée : on ne lit que son propre profil (sauf admin), et jamais le hash
    if (id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Accès interdit' })
    }
    db.query(`SELECT ${PUBLIC_FIELDS} FROM utilisateurs WHERE id = ?`, [id], (err, result) => {
        if (err) return serverError(res, err)
        res.json(result)
    })
})

.put('/:id', authenticateToken, (req, res) => {
    const id = Number(req.params.id)
    const isAdmin = req.user.role === 'admin'
    if (id !== req.user.id && !isAdmin) return res.status(403).json({ message: 'Accès interdit' })
    const { nom, prenom, email, role } = req.body || {}
    // FAILLE 5 corrigée : seul un admin peut changer un rôle (élévation de privilèges)
    const newRole = isAdmin && ROLES.includes(role) ? role : null
    const sql = 'UPDATE utilisateurs SET nom = ?, prenom = ?, email = ?, role = COALESCE(?, role) WHERE id = ?'
    db.query(sql, [nom, prenom, email, newRole, id], (err) => {
        if (err) return serverError(res, err)
        res.json({ message: 'Utilisateur mis à jour' })
    })
})

// FAILLE 6 corrigée : route GET /pass/:pass ("For Test Only") supprimée

module.exports = router
