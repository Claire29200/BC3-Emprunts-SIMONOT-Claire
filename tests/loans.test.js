// Tests d'intégration : node:test + Supertest sur la base MySQL locale
// Lancement : npm test  (la base doit contenir library.sql + emprunts.sql)
process.env.LOGIN_LIMIT = '50' // le rate limit de connexion ne doit pas bloquer les tests
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const app = require('../app')
const db = require('../services/database')
const pool = db.promise()

const BOOK = 4 // "PHP et MySql pour les Nuls", disponible
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv') } // AAAA-MM-JJ
const TEST_EMAIL = 'alice.test@xyz.fr'

let marc, alice, admin // "agents" Supertest = navigateurs qui gardent leur cookie
let loanId

const login = async (email, password) => {
    const agent = request.agent(app)
    const res = await agent.post('/api/users/login').send({ email, password })
    assert.equal(res.status, 200, `connexion ${email}`)
    return agent
}

before(async () => {
    // Remise à zéro : livre de test disponible, sans emprunt, utilisatrice de test recréée
    await pool.execute('DELETE FROM emprunts WHERE id_livre = ?', [BOOK])
    await pool.execute("UPDATE livres SET statut = 'disponible' WHERE id = ?", [BOOK])
    await pool.execute('DELETE FROM utilisateurs WHERE email = ?', [TEST_EMAIL])
    await request(app).post('/api/users/register')
        .send({ name: 'Test', prenom: 'Alice', email: TEST_EMAIL, password: 'motdepasse-solide', role: 'admin' })
    marc = await login('marc@lord.com', 'azerty')
    alice = await login(TEST_EMAIL, 'motdepasse-solide')
    admin = await login('john@smith.com', 'azerty')
})

after(async () => {
    await pool.execute('DELETE FROM emprunts WHERE id_livre = ?', [BOOK])
    await pool.execute("UPDATE livres SET statut = 'disponible' WHERE id = ?", [BOOK])
    await pool.execute('DELETE FROM utilisateurs WHERE email = ?', [TEST_EMAIL])
    await pool.end()
})

// ---------- Authentification ----------
test('sans être connecté, impossible de voir ses emprunts (401)', async () => {
    const res = await request(app).get('/api/loans/me')
    assert.equal(res.status, 401)
})

test('un token forgé est refusé (401)', async () => {
    const jwt = require('jsonwebtoken')
    const fake = jwt.sign({ id: 1, role: 'admin' }, 'secret-devine')
    const res = await request(app).get('/api/loans/me').set('Cookie', `token=${fake}`)
    assert.equal(res.status, 401)
})

test("s'inscrire avec role=admin donne quand même le rôle utilisateur", async () => {
    const res = await alice.get('/api/users/user-role')
    assert.equal(res.body.role, 'utilisateur')
})

// ---------- Validation ----------
test('date de retour au-delà de 30 jours refusée (400)', async () => {
    const res = await marc.post('/api/loans').send({ id_livre: BOOK, date_retour_prevue: inDays(31) })
    assert.equal(res.status, 400)
})

test('date de retour dans le passé refusée (400)', async () => {
    const res = await marc.post('/api/loans').send({ id_livre: BOOK, date_retour_prevue: inDays(-1) })
    assert.equal(res.status, 400)
})

test('date invalide refusée (400)', async () => {
    const res = await marc.post('/api/loans').send({ id_livre: BOOK, date_retour_prevue: '2026-02-31' })
    assert.equal(res.status, 400)
})

test('injection SQL dans id_livre refusée (400)', async () => {
    const res = await marc.post('/api/loans').send({ id_livre: '4 OR 1=1', date_retour_prevue: inDays(7) })
    assert.equal(res.status, 400)
})

test('livre inexistant (404)', async () => {
    const res = await marc.post('/api/loans').send({ id_livre: 99999, date_retour_prevue: inDays(7) })
    assert.equal(res.status, 404)
})

// ---------- CREATE : emprunter ----------
test('Marc emprunte un livre disponible (201) et le livre passe à "emprunté"', async () => {
    const res = await marc.post('/api/loans')
        .send({ id_livre: BOOK, date_retour_prevue: inDays(14), id_utilisateur: 1 }) // id_utilisateur doit être ignoré
    assert.equal(res.status, 201)
    loanId = res.body.id_emprunt
    const [[book]] = await pool.execute('SELECT statut FROM livres WHERE id = ?', [BOOK])
    assert.equal(book.statut, 'emprunté')
    const [[loan]] = await pool.execute('SELECT id_utilisateur FROM emprunts WHERE id_emprunt = ?', [loanId])
    assert.equal(loan.id_utilisateur, 2, "l'emprunteur vient du token, pas du corps")
})

test('un livre déjà emprunté ne peut pas être emprunté à nouveau (409)', async () => {
    const res = await alice.post('/api/loans').send({ id_livre: BOOK, date_retour_prevue: inDays(7) })
    assert.equal(res.status, 409)
})

test('deux emprunts simultanés du même livre : un seul réussit (transaction)', async () => {
    await pool.execute("UPDATE livres SET statut = 'disponible' WHERE id = 1") // libère le livre 1 temporairement
    const results = await Promise.all([
        alice.post('/api/loans').send({ id_livre: 1, date_retour_prevue: inDays(5) }),
        admin.post('/api/loans').send({ id_livre: 1, date_retour_prevue: inDays(5) })
    ])
    const codes = results.map(r => r.status).sort()
    assert.deepEqual(codes, [201, 409])
    // nettoyage : on supprime l'emprunt créé par le test, le livre 1 redevient "emprunté" par Marc
    await pool.execute('DELETE FROM emprunts WHERE id_livre = 1 AND id_utilisateur <> 2')
    await pool.execute("UPDATE livres SET statut = 'emprunté' WHERE id = 1")
})

// ---------- READ : historique ----------
test('Marc voit ses emprunts, avec le retard signalé', async () => {
    const res = await marc.get('/api/loans/me')
    assert.equal(res.status, 200)
    const current = res.body.loans.find(l => l.id_emprunt === loanId)
    assert.equal(current.en_retard, false)
    assert.equal(current.date_retour_prevue, inDays(14))
    assert.ok(res.body.retards >= 1, "l'emprunt de démonstration (livre 1) est en retard")
})

test("Alice ne voit pas les emprunts de Marc", async () => {
    const res = await alice.get('/api/loans/me')
    assert.equal(res.status, 200)
    assert.equal(res.body.loans.some(l => l.id_emprunt === loanId), false)
})

test('la liste de tous les emprunts est réservée au personnel (403 / 200)', async () => {
    assert.equal((await alice.get('/api/loans')).status, 403)
    const res = await admin.get('/api/loans')
    assert.equal(res.status, 200)
    assert.ok(res.body.some(l => l.id_emprunt === loanId))
})

// ---------- UPDATE : retour ----------
test("Alice ne peut pas déclarer le retour du livre de Marc (403, anti-IDOR)", async () => {
    const res = await alice.patch(`/api/loans/${loanId}/return`)
    assert.equal(res.status, 403)
    const [[loan]] = await pool.execute('SELECT date_retour_effective FROM emprunts WHERE id_emprunt = ?', [loanId])
    assert.equal(loan.date_retour_effective, null)
})

test('identifiant de retour invalide (400) ou inexistant (404)', async () => {
    assert.equal((await marc.patch('/api/loans/abc/return')).status, 400)
    assert.equal((await marc.patch('/api/loans/99999/return')).status, 404)
})

test('Marc déclare son retour (200) et le livre redevient disponible', async () => {
    const res = await marc.patch(`/api/loans/${loanId}/return`)
    assert.equal(res.status, 200)
    const [[book]] = await pool.execute('SELECT statut FROM livres WHERE id = ?', [BOOK])
    assert.equal(book.statut, 'disponible')
})

test('un livre déjà rendu ne peut pas être rendu deux fois (409)', async () => {
    const res = await marc.patch(`/api/loans/${loanId}/return`)
    assert.equal(res.status, 409)
})

// ---------- Corrections de l'existant ----------
test("ajouter un livre sans être connecté est refusé (401)", async () => {
    const res = await request(app).post('/api/books').send({ title: 'Pirate' })
    assert.equal(res.status, 401)
})

test("le profil d'un autre utilisateur est interdit et le hash n'est jamais renvoyé", async () => {
    assert.equal((await alice.get('/api/users/2')).status, 403)
    const res = await marc.get('/api/users/2')
    assert.equal(res.status, 200)
    assert.equal(res.body[0].mot_de_passe, undefined)
})

test('les en-têtes de sécurité helmet sont présents (CSP, nosniff)', async () => {
    const res = await request(app).get('/api/books')
    assert.ok(res.headers['content-security-policy'].includes("frame-ancestors 'none'"))
    assert.equal(res.headers['x-content-type-options'], 'nosniff')
})
