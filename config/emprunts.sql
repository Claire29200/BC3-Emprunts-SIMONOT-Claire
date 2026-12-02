-- Fonctionnalité "Emprunts et retours" (cahier des charges §2.3)
-- À exécuter APRÈS library.sql
USE library;

CREATE TABLE IF NOT EXISTS `emprunts` (
  `id_emprunt` int NOT NULL AUTO_INCREMENT,
  `id_utilisateur` int NOT NULL,
  `id_livre` int NOT NULL,
  `date_emprunt` date NOT NULL,
  `date_retour_prevue` date NOT NULL,
  `date_retour_effective` date DEFAULT NULL,          -- NULL = livre pas encore rendu
  PRIMARY KEY (`id_emprunt`),
  KEY `idx_emprunts_utilisateur` (`id_utilisateur`),   -- accélère "mes emprunts"
  KEY `idx_emprunts_livre` (`id_livre`),
  CONSTRAINT `fk_emprunts_utilisateur` FOREIGN KEY (`id_utilisateur`)
    REFERENCES `utilisateurs` (`id`) ON DELETE RESTRICT, -- on garde l'historique : impossible de supprimer
  CONSTRAINT `fk_emprunts_livre` FOREIGN KEY (`id_livre`)
    REFERENCES `livres` (`id`) ON DELETE RESTRICT,       -- un compte ou un livre qui a des emprunts
  CONSTRAINT `chk_emprunts_30_jours` CHECK (
    `date_retour_prevue` > `date_emprunt`
    AND DATEDIFF(`date_retour_prevue`, `date_emprunt`) <= 30)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Donnée de démonstration : le livre 1 est "emprunté" dans le script fourni
-- mais aucun emprunt n'existait. On crée l'emprunt correspondant (Marc, en retard).
INSERT INTO `emprunts` (`id_utilisateur`, `id_livre`, `date_emprunt`, `date_retour_prevue`)
SELECT 2, 1, CURDATE() - INTERVAL 40 DAY, CURDATE() - INTERVAL 10 DAY
WHERE NOT EXISTS (SELECT 1 FROM `emprunts` WHERE `id_livre` = 1 AND `date_retour_effective` IS NULL);

-- Moindre privilège (recommandé) : l'application n'a besoin que du CRUD sur les données
-- REVOKE ALL PRIVILEGES ON library.* FROM 'libr'@'%';
-- GRANT SELECT, INSERT, UPDATE, DELETE ON library.* TO 'libr'@'%';
