require('dotenv').config({ quiet: true })
const fs = require('fs')
const path = require('path')
const mysql = require('mysql2')

// Clé publique RSA de MySQL fournie par nous (récupérée dans le conteneur) :
// le mot de passe est chiffré avec la VRAIE clé, pas une clé envoyée par le réseau
const serverPublicKey = process.env.DB_PUBLIC_KEY
    ? fs.readFileSync(path.join(__dirname, '..', process.env.DB_PUBLIC_KEY), 'utf8')
    : undefined

// Pool de connexions : plusieurs requêtes en parallèle + transactions isolées
// Identifiants lus dans le .env (avant : mot de passe écrit en dur dans le code)
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'library',
    serverPublicKey,
    connectionLimit: 10,
    dateStrings: true // dates renvoyées en 'AAAA-MM-JJ' : pas de décalage de fuseau horaire
})

module.exports = db