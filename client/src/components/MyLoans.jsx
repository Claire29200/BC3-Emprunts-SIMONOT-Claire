import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getMyLoans, returnLoan, frDate } from './loanApi'
import './../styles/booklist.css'

const MyLoans = () => {
    const navigate = useNavigate()
    const [loans, setLoans] = useState([])
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')

    const load = () => getMyLoans()
        .then(data => setLoans(data.loans))
        .catch(err => {
            if (err.status === 401) navigate('/login') // pas connecté : page de connexion
            else setError(err.message)
        })

    useEffect(() => { void load() }, []) // load() gère ses erreurs dans son .catch

    const handleReturn = async (loan) => {
        setMessage(''); setError('')
        try {
            await returnLoan(loan.id_emprunt)
            setMessage(`Retour de « ${loan.titre} » enregistré. Merci !`)
            void load()
        } catch (err) {
            setError(err.message)
        }
    }

    const status = (loan) => {
        if (loan.date_retour_effective) return <span className="badge badge-done">Rendu le {frDate(loan.date_retour_effective)}</span>
        if (loan.en_retard) return <span className="badge badge-late">En retard ({loan.jours_retard} j)</span>
        return <span className="badge badge-ok">En cours</span>
    }

    return (
        <div className="container">
            <h2>Mes emprunts</h2>
            {message && <p className="msg-success">{message}</p>}
            {error && <p className="msg-error">{error}</p>}
            {loans.length === 0 ? (
                <p>Vous n'avez encore emprunté aucun livre.</p>
            ) : (
                <table>
                    <thead>
                        <tr>
                            <th>Image</th>
                            <th>Titre</th>
                            <th>Emprunté le</th>
                            <th>Retour prévu le</th>
                            <th>Statut</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loans.map(loan => (
                            <tr key={loan.id_emprunt} className={loan.en_retard ? 'row-late' : ''}>
                                <td><img className="book-image" src={loan.photo_url} alt={loan.titre} /></td>
                                <td>{loan.titre}<br /><small>{loan.auteur}</small></td>
                                <td>{frDate(loan.date_emprunt)}</td>
                                <td>{frDate(loan.date_retour_prevue)}</td>
                                <td>{status(loan)}</td>
                                <td>
                                    {!loan.date_retour_effective && (
                                        <button onClick={() => handleReturn(loan)}>Déclarer le retour</button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <button onClick={() => navigate('/books')}>Voir la liste des livres</button>
        </div>
    )
}

export default MyLoans
