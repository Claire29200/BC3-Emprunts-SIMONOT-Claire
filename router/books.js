const express = require('express')
const router = express.Router()
const db = require('./../services/database')
const { authenticateToken, requireRole } = require('./../middleware/auth')

// Écriture réservée au personnel (avant : aucune authentification !)
const staffOnly = [authenticateToken, requireRole('gestionnaire', 'admin')]
const fail = (res, err) => { console.error('[books]', err); res.status(500).json({ message: 'Erreur serveur' }) }

router

.get('/', (_, res) => {
    const sql = 'SELECT * FROM livres'
    db.query(sql, (err, results) => {
        if (err) return fail(res, err)
        res.json(results)
    })
})

.post('/', staffOnly, (req, res) => {
    const { title, author, date_publication, isbn, description, status, cover } = req.body
    const sql = 'INSERT INTO livres (titre, auteur, date_publication, isbn, description, statut, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
    db.query(sql, [title, author, date_publication, isbn, description, status || "disponible", cover], (err) => {
        if (err) return fail(res, err) // avant : res.staus(...) (faute de frappe) puis crash
        res.status(201).send('Livre ajouté')
    })
})

.get('/:id', (req, res) => {
    const sql = 'SELECT * FROM livres WHERE id = ?'
    db.query(sql, [req.params.id], (err, result) => {
        if (err) return fail(res, err) // avant : throw err => toute l'API s'arrêtait
        res.json(result)
    })
})

.put('/:id', staffOnly, (req, res) => {
    const { title, author, published_date, isbn, description, status, photo_url } = req.body
    const sql = 'UPDATE livres SET titre = ?, auteur = ?, date_publication = ?, isbn = ?, description = ?, statut = ?, photo_url = ? WHERE id = ?'
    db.query(sql, [title, author, published_date, isbn, description, status, photo_url, req.params.id], (err) => {
        if (err) return fail(res, err)
        res.send('Livre mis à jour')
    })
})

.delete('/:id', staffOnly, (req, res) => {
    const sql = 'DELETE FROM livres WHERE id = ?'
    db.query(sql, [req.params.id], (err) => {
        // La clé étrangère RESTRICT refuse de supprimer un livre qui a un historique d'emprunts
        if (err?.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'Livre lié à des emprunts : suppression impossible' })
        if (err) return fail(res, err)
        res.send('Livre supprimé')
    })
})

module.exports = router
