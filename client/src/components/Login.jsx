import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
const base = import.meta.env.VITE_BASE_URL || '/'

const Login = ({setUserT}) => {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const navigate = useNavigate()

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        try {
            const response = await fetch(base+'api/users/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password }),
                credentials: 'include'
            })

            const data = await response.json()

            if (response.ok) {
                setUserT(data)
                navigate('/dashboard') // Redirige vers le tableau de bord après une connexion réussie
            } else {
                setError(data.message || 'Une erreur est survenue. Veuillez réessayer.')
            }
        } catch (err) {
            setError('Une erreur est survenue. Veuillez réessayer.')
        }
    }

    return (
        <div>
            <form onSubmit={handleSubmit}>
                <input
                    type="text"
                    name="email"
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <input
                    type="password"
                    name="password"
                    placeholder="Mot de passe"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                />
                <button type="submit">Se connecter</button>
            </form>
            {error && <p>{error}</p>}
            <p>Vous n'avez pas de compte ? <Link to="/register">S'inscrire</Link></p>
        </div>
    )
}

export default Login