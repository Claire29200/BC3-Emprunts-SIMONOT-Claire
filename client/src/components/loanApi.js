const base = import.meta.env.VITE_BASE_URL || '/'

// Identifiant strictement numérique avant de l'injecter dans une URL
export const toId = (value) => {
    const n = Number(value)
    if (!Number.isInteger(n) || n <= 0) throw new Error('Identifiant invalide')
    return n
}

// Date dans n jours au format AAAA-MM-JJ (pour l'input type="date")
export const inDays = (n) => {
    const d = new Date()
    d.setDate(d.getDate() + n)
    return d.toLocaleDateString('sv')
}

// Affichage JJ/MM/AAAA
export const frDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

const call = async (path, options = {}) => {
    const res = await fetch(base + path, {
        credentials: 'include', // le cookie HttpOnly est envoyé automatiquement
        headers: { 'Content-Type': 'application/json' },
        ...options
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
        const error = new Error(data.message || 'Une erreur est survenue')
        error.status = res.status
        throw error
    }
    return data
}

export const getMyLoans = () => call('api/loans/me')
export const borrowBook = (bookId, dueDate) =>
    call('api/loans', { method: 'POST', body: JSON.stringify({ id_livre: toId(bookId), date_retour_prevue: dueDate }) })
export const returnLoan = (loanId) => call(`api/loans/${toId(loanId)}/return`, { method: 'PATCH' })
