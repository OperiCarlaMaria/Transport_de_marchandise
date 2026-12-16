# Backlog produit et user stories — Transport de marchandise (FORUS GROUP)

Institut Ivoirien de Technologie · Atelier du Génie Logiciel · L3 Génie Logiciel · Version 1 · Décembre 2026

Sources : *Cahier des charges v2* (dossier 01) et *Répartition des rôles et responsabilités* (cinq rôles pour la V1).
Application correspondante : dossier `05_Application_Complete`.

## 1. Comment lire ce document

- **Priorité** (MoSCoW) : **M** = indispensable pour la V1, **S** = important, **C** = souhaitable.
- **Statut** : **Fait** (réalisé et testé dans le dossier 05), **Partiel** (une partie seulement), **À faire**, **À décider** (attend une réponse de FORUS).
- Une user story suit le modèle : *En tant que [rôle], je veux [action] afin de [bénéfice].*
- Les droits sont contrôlés **côté serveur** : un menu masqué ne suffit pas, l'action est aussi refusée si le rôle n'y a pas droit.

## 2. Les cinq rôles de la V1

| Code | Rôle | Son espace dans l'application |
|---|---|---|
| AD | Administrateur technique | Tableau de bord · Utilisateurs & rôles · Journal d'activité |
| EX | Exploitation | Tableau de bord · Missions · Voyages · Documents · Créer une mission · Saisie hors connexion |
| MS | Manager Solutions Logistiques | Tableau de bord · Missions · Voyages · Écarts à valider · Documents |
| CF | Comptabilité | Tableau de bord · Dossiers à vérifier · Bons de livraison · Historique |
| DG | Direction générale | Tableau de bord · Missions · Historique |

Chaque personne a son propre compte ; un rôle peut être donné à plusieurs personnes. Les chauffeurs, clients et transporteurs partenaires n'ont pas de compte en V1 (prévu en V2).

## 3. Matrice des droits (document « Répartition des rôles »)

| Fonctionnalité | AD | EX | MS | CF | DG | Application |
|---|---|---|---|---|---|---|
| Gérer les comptes | ✓ | – | – | – | – | Fait |
| Créer / modifier une mission | – | ✓ | Lecture | – | – | Fait (modification partielle) |
| Planifier les voyages, affecter les ressources | – | ✓ | Lecture | – | – | Fait (affectation partielle) |
| Suivre les quantités | Lecture | ✓ | ✓ | Lecture | ✓ | Fait |
| Valider ou refuser les écarts | – | – | ✓ | – | Lecture | Fait |
| Ajouter les documents (BL) | – | ✓ | – | – | – | Fait (déclaration du BL) |
| Donner un avis comptable | – | – | – | ✓ | Lecture | Fait |
| Clôturer une mission | – | À décider | ✓ | Avis préalable | – | Fait pour MS |
| Consulter les statistiques | ✓ | ✓ | ✓ | ✓ | ✓ | Fait |
| Consulter l'historique | ✓ tout | ses opérations | ✓ tout | ses dossiers | ✓ tout | Fait (API) ; page pour AD, CF, DG |

Trois règles fixées par le document :
1. Un rôle n'est pas une personne unique.
2. **Celui qui saisit un écart ne peut pas le valider lui-même** (séparation saisie / validation).
3. La clôture est contrôlée : **BL enregistré + écarts traités + avis de la Comptabilité**.

## 4. Épopées

| ID | Épopée | Objectif du cahier des charges |
|---|---|---|
| E1 | Connexion et gestion des rôles | Comptes individuels et permissions |
| E2 | Gestion des missions | Un dossier unique par mission |
| E3 | Voyages et ressources | Suivre chaque voyage, affecter camions et chauffeurs |
| E4 | Saisie terrain et hors connexion | Statut, heure, quantité, photo, même sans réseau |
| E5 | Écarts de quantités | Repérer tôt et traiter les écarts prévu / livré |
| E6 | Documents | Bon de livraison obligatoire pour clôturer |
| E7 | Avis comptable et clôture | Clôture contrôlée |
| E8 | Tableaux de bord et historique | Vue synthétique, retards, anomalies, traçabilité |
| E9 | Qualité et exploitation | Lisibilité, sécurité, tests, documentation |

## 5. User stories de la version 1

### E1 — Connexion et gestion des rôles

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-01 | Utilisateur | me connecter avec mon email et mon mot de passe | accéder à mon espace | M | Fait | Identifiants faux : message d'erreur. Identifiants justes : j'arrive sur mon tableau de bord. La session reste ouverte jusqu'à la déconnexion. |
| US-02 | Utilisateur | ne voir que les menus et boutons de mon rôle | travailler sans erreur ni confusion | M | Fait | Le menu correspond au tableau du §2. Ouvrir une page interdite renvoie au tableau de bord. Une action interdite est refusée par le serveur. |
| US-03 | Utilisateur | changer mon mot de passe | protéger mon compte | M | Fait | Mot de passe actuel exigé. 8 caractères minimum. L'ancien mot de passe ne marche plus. |
| US-04 | Administrateur | créer un compte (nom, email, rôle, mot de passe initial) | donner accès à une nouvelle personne | M | Fait | Email unique. Le compte peut se connecter immédiatement. |
| US-05 | Administrateur | changer le rôle d'un compte | adapter les droits à la fonction | M | Fait | Le changement s'applique tout de suite. Impossible de modifier son propre rôle. |
| US-06 | Administrateur | désactiver ou réactiver un compte | retirer l'accès d'une personne qui part | M | Fait | Un compte désactivé est déconnecté immédiatement et ne peut plus se connecter. |
| US-07 | Administrateur | réinitialiser le mot de passe d'un compte | débloquer quelqu'un qui l'a oublié | M | Fait | Nouveau mot de passe valable tout de suite. L'action est tracée. |
| US-08 | Administrateur | modifier le nom ou l'email d'un utilisateur | garder les comptes à jour | S | À faire | Formulaire de modification ; email toujours unique. |
| US-09 | Administrateur | consulter le journal d'activité | savoir qui a fait quoi et quand | M | Fait | Date, personne, rôle et action. Les plus récentes en premier. |
| US-10 | Administrateur | régler les paramètres généraux de l'application | adapter l'outil sans développeur | C | À faire | À définir avec FORUS (listes d'unités, statuts, etc.). |
| US-11 | Administrateur | être guidé pour sauvegarder et surveiller le système | ne pas perdre les données | C | À faire | Procédure de sauvegarde des dossiers `database` et `uploads` ; vérification de l'état du serveur. |

### E2 — Gestion des missions

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-12 | Exploitation | créer une mission (client, marchandise, lieux, date, quantité, unité, nombre de voyages) | ouvrir un dossier de transport | M | Fait | Champs obligatoires contrôlés. Numéro `MIS-xxx` attribué. Statut « À planifier ». Seule l'Exploitation peut créer. |
| US-13 | Exploitation | modifier une mission (statut, responsable, notes, informations) | garder le dossier à jour | M | Partiel | Statut, responsable et notes modifiables par l'API ; seul le statut l'est dans l'écran. Une mission clôturée n'est plus modifiable. |
| US-14 | Utilisateur | rechercher et filtrer les missions | retrouver vite un dossier | M | Fait | Recherche par numéro, client, destination, référence. Filtre par statut. |
| US-15 | Utilisateur | ouvrir le dossier complet d'une mission | tout voir au même endroit | M | Fait | Informations, avancement, voyages, mises à jour, documents, avis comptable. |
| US-16 | Exploitation | enregistrer les informations d'un client une seule fois (fiche client) | éviter les ressaisies | S | À faire | Fiche client réutilisable à la création d'une mission. |

### E3 — Voyages et ressources

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-17 | Exploitation | découper une mission en voyages | suivre chaque trajet | M | Fait | Quantité répartie à parts égales entre les voyages créés. |
| US-18 | Exploitation | affecter un camion, un chauffeur ou un transporteur partenaire à un voyage | savoir qui transporte quoi | M | Partiel | L'API accepte chauffeur et camion ; le formulaire de l'écran reste à ajouter. Transporteurs partenaires : à faire. |
| US-19 | Exploitation | mettre à jour le statut d'un voyage | suivre l'avancement | M | Fait | Statuts : à planifier, chargement, en route, livré, incident. |
| US-20 | Exploitation | enregistrer les quantités chargées et livrées | calculer l'écart | M | Fait | Quantités positives. L'écart se calcule tout seul. |
| US-21 | Exploitation | ajouter des observations sur un voyage | garder la trace des événements | M | Fait | Commentaire enregistré et visible dans le dossier. |
| US-22 | Manager | consulter tous les voyages en lecture seule | superviser sans modifier | M | Fait | Aucun bouton de modification pour le Manager. |
| US-23 | Exploitation | gérer la flotte et les chauffeurs (listes) | choisir rapidement dans une liste | S | À faire | Listes camions et chauffeurs ; remplace la saisie libre. |

### E4 — Saisie terrain et hors connexion

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-24 | Exploitation | saisir pour le chauffeur un statut, une heure, une quantité et une photo | enregistrer ce qui se passe sur le terrain | M | Fait | Photo de 2 Mo maximum, formats image uniquement. Visible dans la chronologie de la mission. |
| US-25 | Exploitation | saisir sans connexion Internet | ne rien perdre quand le réseau coupe | M | Fait | La saisie est gardée sur l'appareil (« En attente »), puis envoyée automatiquement au retour du réseau ou avec le bouton. |
| US-26 | Exploitation | signaler un problème (incident) | alerter le Manager | M | Fait | Statut « Incident / à vérifier » : la mission passe à « À vérifier ». |

### E5 — Écarts de quantités

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-27 | Manager | voir la liste des écarts prévu / livré | les traiter tôt | M | Fait | Écart affiché en quantité et en unité, avec l'état de la validation. |
| US-28 | Manager | valider un écart avec un commentaire | le justifier | M | Fait | Décision enregistrée avec la personne et la date. Quantités non modifiées. |
| US-29 | Manager | refuser un écart avec une justification | demander une correction | M | Fait | Justification obligatoire. La mission reste « À vérifier ». Une nouvelle saisie rouvre la validation. |
| US-30 | Direction / Comptable | voir les écarts en lecture seule | suivre sans décider | S | Fait | Aucun bouton Valider / Refuser. |
| US-31 | Responsable | être empêché de valider un écart que j'ai saisi | respecter la séparation saisie / validation | M | Fait | Refus avec le message « Séparation des tâches ». |
| US-32 | Manager | suivre les missions en retard | agir avant que ça empire | S | Partiel | Les missions « À vérifier » sont visibles ; le retard par rapport à la date prévue reste à ajouter. |

### E6 — Documents

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-33 | Exploitation | déclarer qu'un bon de livraison (BL) est reçu | débloquer la clôture | M | Fait | Statut BL « Reçu ». Action tracée. Seule l'Exploitation peut le faire. |
| US-34 | Exploitation | importer le fichier du BL (PDF ou photo) | le retrouver et le faire vérifier | S | À faire | Fichier stocké et consultable depuis le dossier. |
| US-35 | Comptabilité / Manager | voir quels BL sont reçus ou manquants | préparer la clôture | M | Fait | Liste par mission, compteur « reçus / manquants ». |
| US-36 | Comptabilité | signaler un document manquant ou incorrect et demander une correction | obtenir un dossier complet | S | À faire | Signalement visible par l'Exploitation. |

### E7 — Avis comptable et clôture

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-37 | Comptabilité | enregistrer mon avis avant la clôture | confirmer que les justificatifs sont présents | M | Fait | Seule la Comptabilité peut le faire. Avis affiché « Enregistré ». |
| US-38 | Comptabilité | émettre une réserve plutôt qu'un accord | bloquer une clôture douteuse | S | À faire | Réserve motivée, visible par le Manager. |
| US-39 | Manager | clôturer une mission uniquement si BL reçu, écarts traités et avis donné | éviter les clôtures incomplètes | M | Fait | Chaque condition manquante est annoncée par un message précis. Contournement par changement de statut impossible. |
| US-40 | Exploitation | pouvoir clôturer « selon autorisation » | gagner du temps sur les petits dossiers | C | À décider | Le document dit « selon autorisation » sans préciser qui autorise. Pour l'instant, seul le Manager clôture. |
| US-41 | Utilisateur | qu'une mission clôturée ne puisse plus être modifiée | garder un dossier fiable | M | Fait | Toute modification renvoie un refus explicite. |

### E8 — Tableaux de bord et historique

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-42 | Utilisateur | un tableau de bord adapté à mon rôle | voir ce qui me concerne | M | Fait | Message d'accueil et boutons propres au rôle. |
| US-43 | Direction | connaître le nombre de missions en cours, les écarts et les documents manquants | piloter l'activité | M | Fait | Compteurs à jour à chaque chargement. |
| US-44 | Direction | voir les quantités totales transportées et livrées | mesurer l'activité | S | À faire | Totaux par période. |
| US-45 | Direction / Comptabilité | consulter l'historique | retrouver une décision | M | Fait | Direction : toute l'activité. Comptabilité : ses propres actions. |
| US-46 | Direction / Manager | des rapports d'activité | décider à partir des données | S | À faire | Format et contenu à valider avec FORUS. |

### E9 — Qualité et exploitation

| ID | En tant que… | Je veux… | Afin de… | Prio | Statut | Critères d'acceptation |
|---|---|---|---|---|---|---|
| US-47 | Utilisateur | des textes lisibles sur ordinateur et smartphone | travailler sans effort | M | Fait | Texte agrandi, mise en page adaptée au mobile. |
| US-48 | Équipe | une API documentée et testée | maintenir l'application | M | Fait | Documentation `/api-docs`, 14 tests automatiques. |
| US-49 | Administrateur | que les mots de passe soient protégés et les tentatives limitées | sécuriser les accès | M | Fait | Mots de passe chiffrés, limite d'essais de connexion, session de 24 h. |

## 6. Hors première version

| Élément | Version prévue (cahier des charges) |
|---|---|
| Devis et capacité (règles métier, palettes non gerbables) | V2, en tête de liste |
| Frais de route : demandes, validation selon plafond, justificatifs | V2 |
| **Avance de frais et de carburant avant le départ** (étape ajoutée par FORUS) | V2, avec les frais de route |
| Alertes et notifications | V2 |
| Accès des transporteurs partenaires et des clients | V2 |
| Rôle Commercial | V2, à confirmer |
| Accès direct des chauffeurs | Pas prévu en V1 (les gestionnaires saisissent pour eux) |
| Achats et réparations | Plus tard, après finalisation du circuit FORUS |
| Facturation et recouvrement | Plus tard : le logiciel actuel reste en place |
| Géolocalisation GPS, comptabilité complète | Exclus d'office |

## 7. Questions ouvertes pour FORUS

1. **Qui peut clôturer ?** Le Manager seul, ou aussi l'Exploitation « selon autorisation » (US-40) ?
2. **Statuts réels** d'une mission et d'un voyage : FORUS doit les transmettre. Ceux de l'application sont provisoires.
3. **Administrateur technique** : la Direction générale doit désigner la personne.
4. **Nom et fonctions du logiciel de gestion actuel**, pour éviter de recréer des fonctions existantes.
5. **Écart** : à partir de quand un voyage non livré compte-t-il comme écart ?

## 8. Définition de « terminé »

Une user story est terminée quand :
- les critères d'acceptation sont vérifiés ;
- le droit est contrôlé **côté serveur** et masqué côté écran ;
- l'action importante est enregistrée dans le journal d'activité ;
- un test automatique couvre la règle métier ;
- la documentation de l'API est à jour.
