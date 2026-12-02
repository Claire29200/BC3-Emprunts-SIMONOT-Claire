# Guide d'installation

## Installation en local

### Initialiser le projet

1. Verifier la présence de Node.js et NPM
```shell
node -v
npm -v
```


2. installer les dépendances
```shell
npm i
```
```shell 
cd client
npm i
cd  ..
```

2. Importer le script SQL dans votre base de donnée
```shell
    mysql -u [username] -p [database_name] < ./config/library.sql
```
Un mot de passe vous sera alors demandé, dans le cas ou aucun mot de passe n'es configuré sur votre base, vous pouvez retirer le `-p`
Par exemple pour un utilisateur root sans mot de passe avec une base de donnée library:
```shell
    mysql -u root library < ./config/library.sql
```


### Lancer le projet


**Afin de lancer le projet en local, commentez la ligne 8 ( base ) du ficher vite.config.js ( celle ci doit être décommentée pour la mise en production" ) en cas de build en local, récupérez le fichier ou son contenu : .env.production du dossier client**

**En cas de problème baseURL : indiquez une variable baseURL avec comme valeure : ""** 

1. Exécuter le serveur et le client dans 2 terminaux différents
```shell
node app.js
```
```shell
cd client
npm run dev
```

2. Accéder à l'Application
Ouvrez votre navigateur et allez sur la page http://localhost:5174 et http://localhost:3000 pour l'api.

Attention les appels API ne sont pas diriger vers le 3000, il faut donc les modifiers

3. Connexion
Connectez vous à l'aide d'un des comptes via la page Connexion
**Rôle Admin :**
```
john@smith.com
azerty
```

OU
**Rôle utilisateur :**
```
marc@lord.com 
azerty
```
