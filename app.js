require('dotenv').config({ quiet: true })
const express = require('express')
const server = require('./server')

const app = express()
app.disable('x-powered-by') // ne pas annoncer « Express » aux attaquants
// Avant : baseUrl et path utilisés sans être définis => crash au démarrage
app.use('/', server)

// On ne démarre le serveur que si on lance "node app.js" (pas pendant les tests)
if (require.main === module) {
    const port = Number(process.env.PORT) || 3000
    app.listen(port, () => console.info(`server démarré sur le port ${port}`))
}

module.exports = app