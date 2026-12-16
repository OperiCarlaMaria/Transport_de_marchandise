# Transport de marchandise — FORUS GROUP (dossier 05)

Application complète : **front identique à la maquette V1** (`03_Frontend/FORUS_V1_front_test.html`, avec le logo FORUS, des textes plus grands et un menu propre à chaque rôle) + **backend Node/Express** qui enregistre les données.

```
05_Application_Complete/
├── frontend/   index.html (la V1 connectée à l'API) + assets/ (logo)
└── backend/    API Express, règles métier, tests, documentation Swagger
```

## Lancer l'application

Prérequis : Node.js 18 ou plus.

```bash
cd 05_Application_Complete/backend
npm install
npm start
```

Puis ouvrir **http://localhost:3000** (le serveur sert aussi le front, rien d'autre à lancer).

- Documentation de l'API : http://localhost:3000/api-docs
- Tests automatiques : `npm test`
- Remettre les données de démonstration à zéro : `npm run reset-db` puis relancer

Variables d'environnement (facultatives) : `PORT` (3000), `JWT_SECRET` (obligatoire si `NODE_ENV=production`), `DATA_DIR` pour changer le dossier des données.

## Connexion et comptes

L'application s'ouvre sur un **écran de connexion** : chaque personne se connecte avec son email et son mot de passe, et voit les actions de son rôle. La session reste ouverte sur l'appareil jusqu'à « Déconnexion » (ou 24 h).

Au tout premier démarrage, un compte par rôle est créé :

| Rôle | Email | Mot de passe initial |
|---|---|---|
| Administrateur technique (AD) | admin@forus.ci | admin123 |
| Exploitation (EX) | exploitation@forus.ci | forus2026 |
| Manager Solutions Logistiques (MS) | manager@forus.ci | forus2026 |
| Comptabilité (CF) | comptabilite@forus.ci | forus2026 |
| Direction générale (DG) | direction@forus.ci | forus2026 |

**À changer dès la première connexion** (bouton « Mon compte »).

L'**Administrateur technique** gère tout depuis la page « Utilisateurs & rôles » : créer un compte (nom, email, rôle, mot de passe initial), changer le rôle d'une personne, réinitialiser son mot de passe, activer ou désactiver son accès (un compte désactivé est déconnecté immédiatement). Les droits sont **appliqués par le serveur**, pas seulement dans l'affichage.

Au moins 8 caractères pour un mot de passe. Pour la mise en production, définir `JWT_SECRET` (obligatoire avec `NODE_ENV=production`).

## Droits et espaces par rôle

Chaque rôle ne voit que le strict nécessaire, selon le document « Répartition des rôles et responsabilités » (voir aussi `04_Backlog_User_Stories`). Les droits sont contrôlés par le serveur.

| Rôle | Menu | Peut faire |
|---|---|---|
| Administrateur technique | Tableau de bord, Utilisateurs & rôles, Journal d'activité | Gérer les comptes, rôles, mots de passe, accès ; consulter le journal. Ne touche pas aux opérations. |
| Exploitation | Tableau de bord, Missions, Voyages, Documents, Créer une mission, Saisie hors connexion | Créer et modifier les missions, mettre à jour les voyages, saisir quantités, observations et photos, déclarer le BL. |
| Manager Solutions Logistiques | Tableau de bord, Missions, Voyages, Écarts à valider, Documents | Valider ou refuser les écarts (avec commentaire), clôturer une mission. Lecture seule sur le reste. |
| Comptabilité | Tableau de bord, Dossiers à vérifier, Bons de livraison, Historique | Consulter les dossiers et BL, donner l'avis comptable. |
| Direction générale | Tableau de bord, Missions, Historique | Consulter uniquement. |

Règles : celui qui saisit un écart ne peut pas le valider ; la clôture exige le BL reçu, les écarts traités et l'avis comptable ; une mission clôturée n'est plus modifiable. Tout le monde peut changer son mot de passe (bouton « Mon compte »).

Le journal d'activité est visible en entier par l'Administrateur, le Manager et la Direction ; l'Exploitation et la Comptabilité ne voient que leurs propres actions. Pour permettre à l'Exploitation de clôturer « selon autorisation », ajouter `'EX'` à `CLOSE_ROLES` dans `backend/src/logic.js`.

## Points de fonctionnement

- Données stockées dans `backend/database/*.json` (créées et remplies avec les données de la V1 au premier démarrage, ignorées par Git).
- Photos des saisies terrain : `backend/uploads/` (ignorées par Git).
- Saisie hors connexion : sans réseau, la mise à jour est gardée sur l'appareil (statut « En attente »), puis envoyée automatiquement au retour de la connexion, ou avec le bouton « Synchroniser maintenant ».
- Modifier un voyage rouvre la validation de son écart ; une mission clôturée n'est plus modifiable.
- Le changement de statut « Clôturée » passe par les mêmes contrôles que le bouton de clôture.

## Git

Le fichier `.gitignore` exclut `node_modules`, les données et les photos. Le dossier `database/` est conservé via `.gitkeep`.
