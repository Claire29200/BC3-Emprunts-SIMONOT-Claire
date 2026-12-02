import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getMyLoans } from './loanApi'

// Message affiché sur le compte dès qu'un emprunt dépasse sa date de retour (cahier des charges §2.3)
const OverdueBanner = () => {
    const [count, setCount] = useState(0)
    const location = useLocation()

    useEffect(() => {
        getMyLoans()
            .then(data => setCount(data.retards))
            .catch(() => setCount(0)) // visiteur non connecté : pas de bandeau
    }, [location.pathname])

    if (!count) return null
    return (
        <div className="overdue-banner" role="alert">
            Vous avez {count} emprunt{count > 1 ? 's' : ''} en retard. Merci de rapporter
            {count > 1 ? ' ces livres' : ' ce livre'} au plus vite.{' '}
            <Link to="/loans">Voir mes emprunts</Link>
        </div>
    )
}

export default OverdueBanner
