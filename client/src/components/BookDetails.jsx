import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { borrowBook, inDays } from './loanApi'
const base = import.meta.env.VITE_BASE_URL || '/'

const BookDetails = () => {
    const { bookId } = useParams()
    const navigate = useNavigate()
    const [book, setBook] = useState(null)
    const [userRole, setUserRole] = useState('')
    const [dueDate, setDueDate] = useState(inDays(14)) // proposition par défaut : 14 jours
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')

    useEffect(() => {
        fetch(`${base}api/books/${bookId}`, {
            credentials: 'include'
        })
            .then(response => response.json())
            .then(data => setBook(data[0]))
            .catch(error => console.error('Erreur:', error));

        fetch(base+'api/users/user-role', {
            credentials: 'include'
        })
            .then(response => response.ok ? response.json() : { role: 'Guest' }) // 401 => visiteur
            .then(data => setUserRole(data.role))
            .catch(() => setUserRole('Guest'));
    }, [bookId]);

    const handleBack = () => {
        navigate('/books');
    };

    const handleEdit = () => {
        navigate(`/edit_book/${bookId}`);
    };

    const handleDelete = () => {
        console.log('Supprimer le livre:', bookId);
    };

    const handleBorrow = async (e) => {
        e.preventDefault()
        setMessage(''); setError('')
        try {
            await borrowBook(bookId, dueDate)
            setBook({ ...book, statut: 'emprunté' })
            setMessage('Emprunt enregistré ! Retrouvez-le dans « Mes emprunts ».')
        } catch (err) {
            setError(err.message) // message renvoyé par l'API (400, 409, 429...)
        }
    }

    if (!book) {
        return <p>Livre non trouvé</p>;
    }

    return (
        <div className="container">
            <div className="details">
                <h3>{book.titre}</h3>
                <img className="book-image" src={book.photo_url} alt={book.titre} />
                <p>Auteur : {book.auteur}</p>
                <p>Année de publication : {book.date_publication}</p>
                <p>ISBN : {book.isbn}</p>
                <p>Statut : <strong>{book.statut}</strong></p>
            </div>
            {message && <p className="msg-success">{message}</p>}
            {error && <p className="msg-error">{error}</p>}
            {book.statut === 'disponible' && userRole && userRole !== 'Guest' && (
                <form className="borrow-form" onSubmit={handleBorrow}>
                    {/* min / max : confort pour l'utilisateur. La vraie règle est vérifiée par le serveur */}
                    <label htmlFor="due">Date de retour prévue (30 jours max) :</label>
                    <input id="due" type="date" value={dueDate} min={inDays(1)} max={inDays(30)}
                        onChange={(e) => setDueDate(e.target.value)} required />
                    <button type="submit">Emprunter ce livre</button>
                </form>
            )}
            {book.statut === 'disponible' && userRole === 'Guest' && (
                <p><Link to="/login">Connectez-vous</Link> pour emprunter ce livre.</p>
            )}
            <div className="back-button">
                <button onClick={handleBack}>Retour à la liste des livres</button>
                {['admin', 'gestionnaire'].includes(userRole) && (
                    <>
                        <button onClick={handleEdit}>Modifier le livre</button>
                        <button onClick={handleDelete}>Supprimer le livre</button>
                    </>
                )}
            </div>
        </div>
    );
};

export default BookDetails
