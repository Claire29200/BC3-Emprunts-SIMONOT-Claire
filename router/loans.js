const express = require('express')
const rateLimit = require('express-rate-limit')
const db = require('./../services/database')
const { authenticateToken, requireRole } = require('./../middleware/auth')

const router = express.Router()
const pool = db.promise() // version "promesses" du pool : permet async/await et les transactions

const MAX_DAYS = 30

// Anti-spam : limite les emprunts en rafale (disponibilité)
const writeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.LOAN_LIMIT) || 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Trop de requêtes, réessayez plus tard' }
})

// Identifiant strictement entier positif, sinon null ("4 OR 1=1" => null)
const parseId = (value) => {
    const n = Number(value)
    return Number.isInteger(n) && n > 0 ? n : null
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const serverError = (res, err) => {
    console.error('[loans]', err) // détail en log serveur uniquement
    res.status(500).json({ message: 'Erreur serveur' })
}

// Toutes les routes d'emprunt exigent d'être connecté
router.use(authenticateToken)

// ---------- CREATE : emprunter un livre disponible ----------
router.post('/', writeLimiter, async (req, res) => {
    const bookId = parseId(req.body?.id_livre)
    const dueDate = req.body?.date_retour_prevue
    if (!bookId) return res.status(400).json({ message: 'Livre invalide' })
    if (typeof dueDate !== 'string' || !DATE_RE.test(dueDate)) {
        return res.status(400).json({ message: 'Date de retour invalide (AAAA-MM-JJ)' })
    }

    let conn
    try {
        // La règle des 30 jours est calculée par MySQL (même horloge que CURDATE)
        const [[check]] = await pool.execute('SELECT DATEDIFF(?, CURDATE()) AS jours', [dueDate])
        if (check.jours === null || check.jours < 1 || check.jours > MAX_DAYS) {
            return res.status(400).json({ message: `La date de retour doit être comprise entre demain et ${MAX_DAYS} jours` })
        }

        conn = await pool.getConnection()
        await conn.beginTransaction()
        // FOR UPDATE verrouille la ligne : deux emprunts simultanés du même livre sont impossibles
        const [books] = await conn.execute('SELECT statut FROM livres WHERE id = ? FOR UPDATE', [bookId])
        if (books.length === 0) {
            await conn.rollback()
            return res.status(404).json({ message: 'Livre introuvable' })
        }
        if (books[0].statut !== 'disponible') {
            await conn.rollback()
            return res.status(409).json({ message: 'Ce livre est déjà emprunté' })
        }
        // L'emprunteur vient TOUJOURS du token, jamais du corps de la requête
        const [result] = await conn.execute(
            'INSERT INTO emprunts (id_utilisateur, id_livre, date_emprunt, date_retour_prevue) VALUES (?, ?, CURDATE(), ?)',
            [req.user.id, bookId, dueDate]
        )
        await conn.execute("UPDATE livres SET statut = 'emprunté' WHERE id = ?", [bookId])
        await conn.commit()
        res.status(201).json({ message: 'Emprunt enregistré', id_emprunt: result.insertId })
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {})
        serverError(res, err)
    } finally {
        if (conn) conn.release() // on rend toujours la connexion au pool
    }
})

const STAFF = ['gestionnaire', 'admin']

// Champs renvoyés au client : en_retard est calculé par MySQL
// (non rendu ET date prévue dépassée), avec l'horloge du serveur, pas celle du navigateur
const LOAN_FIELDS = `e.id_emprunt, e.id_livre, l.titre, l.auteur, l.photo_url,
    e.date_emprunt, e.date_retour_prevue, e.date_retour_effective,
    (e.date_retour_effective IS NULL AND CURDATE() > e.date_retour_prevue) AS en_retard,
    GREATEST(DATEDIFF(CURDATE(), e.date_retour_prevue), 0) AS jours_retard`

// ---------- READ : historique de MES emprunts + nombre de retards ----------
router.get('/me', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT ${LOAN_FIELDS}
             FROM emprunts e JOIN livres l ON l.id = e.id_livre
             WHERE e.id_utilisateur = ?
             ORDER BY e.date_retour_effective IS NOT NULL, e.date_retour_prevue`,
            [req.user.id] // uniquement les emprunts de l'utilisateur du token
        )
        const loans = rows.map(r => ({ ...r, en_retard: Boolean(r.en_retard) }))
        res.json({ loans, retards: loans.filter(l => l.en_retard).length })
    } catch (err) {
        serverError(res, err)
    }
})

// ---------- READ (gestionnaire / admin) : tous les emprunts en cours ----------
router.get('/', requireRole(...STAFF), async (_, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT ${LOAN_FIELDS}, u.nom, u.prenom
             FROM emprunts e JOIN livres l ON l.id = e.id_livre JOIN utilisateurs u ON u.id = e.id_utilisateur
             WHERE e.date_retour_effective IS NULL
             ORDER BY e.date_retour_prevue`
        )
        res.json(rows.map(r => ({ ...r, en_retard: Boolean(r.en_retard) })))
    } catch (err) {
        serverError(res, err)
    }
})
// ---------- UPDATE : déclarer le retour d'un livre ----------
router.patch('/:id/return', writeLimiter, async (req, res) => {
    const loanId = parseId(req.params.id)
    if (!loanId) return res.status(400).json({ message: 'Emprunt invalide' })

    let conn
    try {
        conn = await pool.getConnection()
        await conn.beginTransaction()
        const [loans] = await conn.execute(
            'SELECT id_utilisateur, id_livre, date_retour_effective FROM emprunts WHERE id_emprunt = ? FOR UPDATE',
            [loanId]
        )
        if (loans.length === 0) {
            await conn.rollback()
            return res.status(404).json({ message: 'Emprunt introuvable' })
        }
        const loan = loans[0]
        // Anti-IDOR : seul l'emprunteur (ou le personnel, au comptoir) peut déclarer le retour
        const isStaff = STAFF.includes(req.user.role)
        if (loan.id_utilisateur !== req.user.id && !isStaff) {
            await conn.rollback()
            return res.status(403).json({ message: 'Accès interdit' })
        }
        if (loan.date_retour_effective !== null) {
            await conn.rollback()
            return res.status(409).json({ message: 'Ce livre a déjà été rendu' })
        }
        // Double verrou : la condition sur l'emprunteur est AUSSI dans la requête SQL
        const [upd] = await conn.execute(
            `UPDATE emprunts SET date_retour_effective = CURDATE()
             WHERE id_emprunt = ? AND date_retour_effective IS NULL AND (id_utilisateur = ? OR ?)`,
            [loanId, req.user.id, isStaff ? 1 : 0]
        )
        if (upd.affectedRows !== 1) {
            await conn.rollback()
            return res.status(409).json({ message: 'Retour impossible' })
        }
        await conn.execute("UPDATE livres SET statut = 'disponible' WHERE id = ?", [loan.id_livre])
        await conn.commit()
        res.json({ message: 'Retour enregistré' })
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {})
        serverError(res, err)
    } finally {
        if (conn) conn.release()
    }
})
module.exports = router
