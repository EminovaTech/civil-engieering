# Spécification du produit de démonstration

Plateforme de gestion pour un bureau d'ingénierie civile (Eminova Technologies).

- **Source :** `docs/mockup.html` (maquette). Aucun document d'architecture disponible.
- **Validation métier :** aucune. Cette spécification fait foi pour la démonstration.
- **Cible :** une interface complète, branchée sur une API simulée, dans laquelle le backend réel sera greffé plus tard sans réécrire les écrans.

Les points marqués **[Décision]** corrigent ou complètent la maquette.

---

## 1. Portée

**Dans la démonstration :** les 16 espaces de travail, leurs tiroirs de détail, les règles de blocage, la connexion par compte (un par rôle), les données d'exemple.

**Hors démonstration (simulé par l'API factice) :** authentification de production (fournisseur d'identité, MFA, mot de passe oublié), connecteurs d'appels d'offres, extraction IA, lecture de plans, mail/agenda/chat réels, ERP, signature électronique, registres professionnels, moteur BPMN.

**Langue et formats :** interface en anglais comme la maquette ; montants en rands (ZAR) ; dates affichées en `AAAA-MM-JJ` ; fuseau `Africa/Johannesburg`.

## 2. Architecture de l'interface

### 2.1 Choix techniques **[Décision]**

| Sujet | Choix |
|---|---|
| Base | React, TypeScript, Vite (site statique, compatible Render) |
| Données serveur | TanStack Query |
| API factice | Mock Service Worker (MSW), avec les données de `SEED` et `SEED2` |
| Contrat | OpenAPI 3.1 dans `api/openapi.yaml` ; types TypeScript générés |
| Routage | une URL par espace et par fiche, par exemple `/design/DP-014-S03` |
| Style | variables CSS de la maquette reprises telles quelles (thèmes clair et sombre) |

### 2.2 Règles pour que le backend se branche sans réécriture

1. Aucun composant ne lit les données d'exemple. Tout passe par le client HTTP.
2. Seule la variable `VITE_API_URL` change pour passer de l'API factice à l'API réelle.
3. Les règles métier vivent côté API (factice, puis réelle). L'interface n'en recalcule aucune.
4. Chaque fiche renvoie les actions possibles pour l'utilisateur courant. L'interface affiche les boutons d'après cette liste :

```json
{
  "id": "DP-014-S03",
  "state": "In Review",
  "version": 7,
  "actions": [
    { "name": "approve", "allowed": false,
      "blockers": [{ "code": "APPROVER_REGISTRATION_EXPIRED", "message": "Registration expired 2026-09-30" }] },
    { "name": "request-changes", "allowed": true, "blockers": [] }
  ]
}
```

5. Chaque écran gère quatre états : chargement, vide, erreur, données.
6. Aucune valeur écrite en dur dans les écrans (date du jour, indicateurs, KPI).

### 2.3 Conventions d'API

- Préfixe `/api/v1`, JSON, jeton `Authorization: Bearer` obtenu à la connexion (§3.1).
- Listes : `?page=&pageSize=&sort=&filtre=` ; réponse `{ items, total, page, pageSize }`.
- Changements d'état : `POST /ressource/{id}/actions/{nom}`. Jamais de `PATCH` sur `state`.
- Concurrence : champ `version` renvoyé dans `If-Match` ; conflit = `409`.
- Créations et synchronisation hors ligne : en-tête `Idempotency-Key`.
- Erreurs : `{ code, message, blockers[] }` avec `401` (session absente ou expirée), `403` (droit), `409` (conflit), `422` (règle métier).
- Montants : entiers en ZAR. Dates : ISO 8601. Identifiants : chaînes lisibles attribuées par le serveur.
- Fichiers : `POST /files` renvoie `{ id, sha256, size }` ; les ressources référencent cet identifiant.
- L'audit est écrit par l'API à chaque action. L'interface ne l'écrit jamais.

## 3. Rôles

`md` Executive approver, `bm` Bid manager, `pm` Project manager, `tl` Technical lead, `dl` Design lead, `eng` Engineer, `qs` Quantity reviewer, `qm` Quality manager, `dc` Document controller, `site` Site inspector, `com` Commercial lead, `client` externe, `admin`.

### 3.1 Connexion **[Décision]**

Le sélecteur de rôle de la maquette est supprimé. Pour changer de profil, on se déconnecte puis on se connecte avec un autre compte.

- **Écran de connexion** (`/login`) : e-mail et mot de passe. Sans session, toute URL y renvoie, puis revient à la page demandée après connexion.
- **Comptes d'exemple :** un par rôle (13), avec des personnes fictives et des adresses en `@demo.test`. Ils partagent un mot de passe de démonstration, défini dans le fichier de données d'exemple et indiqué dans le `README.md`.
- **Session :** la connexion renvoie un jeton, envoyé ensuite dans `Authorization: Bearer`. L'API en déduit l'utilisateur, son rôle et son organisation ; le client ne les transmet jamais. La session survit au rechargement de la page. Une réponse `401` renvoie à la connexion.
- **Interface :** les rôles internes voient tous les espaces, sauf Administration, réservé à `admin`. Le compte `client` arrive sur le portail et n'a accès à rien d'autre. La barre du haut affiche le nom, le rôle et « Se déconnecter ».
- **Données :** se déconnecter vide le cache de l'interface, mais conserve les données modifiées. Un parcours peut ainsi passer d'un profil à l'autre (soumettre avec l'un, approuver avec l'autre). La file hors ligne reste attachée à son auteur.
- **Deux profils côte à côte :** la session est propre à chaque onglet ; les données d'exemple sont communes aux onglets du même navigateur.

**API :** `POST /auth/login`, `POST /auth/logout`, `GET /session`.

Cette connexion est une mise en scène, pas une protection : avec l'API factice, comptes et données sont lisibles dans le code livré au navigateur. N'y mettre aucune donnée réelle ni aucun mot de passe utilisé ailleurs. Le backend réel remplacera ces routes.

La barre du haut garde le choix du projet et la bascule en ligne / hors ligne. La remise à zéro des données (`POST /demo/reset`, API factice uniquement) passe dans l'écran Administration.

### 3.2 Droits

**Droits réservés [Décision]** (les autres actions internes sont ouvertes à tous les rôles internes) :

| Action | Rôles |
|---|---|
| Décider un appel d'offres | `bm`, `md` |
| Approuver le dossier de préparation | `bm`, `tl`, `com`, `md`, chacun pour sa ligne |
| Approuver un lot d'études | l'approbateur désigné, inscription valide |
| Approuver un changement | `pm` jusqu'à 250 000 ; `md` jusqu'à 2 000 000 ; conseil au-delà |
| Approuver un métré | `qs` |
| Émettre, remplacer un document | `dc` |
| Vérifier l'efficacité d'une NCR | `qm`, différent du responsable |
| Administration | `admin` |
| Portail | `client`, limité à son organisation |

La maquette laisse aussi `eng` et `site` approuver des changements : à ne pas reproduire.

## 4. Modèle de données

| Entité | Champs principaux |
|---|---|
| Person | id, name, role, body, category, registrationNo, expires, **status calculé** |
| Project | id, name, client, sector, province, contract, tier (A/B/C), gate (0-11), stage, fee, burn, earned, forecast, health (good/warn/crit), pmId, start, end, milestones[], gateEvidence |
| Milestone | name, date, status (done/planned/at-risk/late) |
| Opportunity | id, name, client, value, route, deadline, stage, probability, score (6 critères de 1 à 5), checks (4 booléens), projectId |
| Tender | id, ocid, sources[], reference, title, buyer, type, sector, discipline, province, value, closing, briefing, briefingMissed, cidbRequirement, documentCount, addenda, status, decision |
| Profile | version, approved, cidbGrade, cidbClass, valueMin, valueMax, capacityPM, capacityEng, provinces[], disciplines[], exclusions[], watchlist[], keywords[], alertCadence |
| VaultItem | id, item, reference, expires, status, ownerId |
| Source | id, name, kind, terms, status, lastRun, count, enabled, cadence |
| ReadinessPack | tenderId, snapshot, frozenAt, status, score, docs[], requirements[], gaps[], questions[], wbs[], resources[], approvals, recommendation |
| Requirement | id, text, category, mandatory, ownerRole, status (Covered/Gap/Open/Needs clarification), evidence, confidence |
| DesignPackage | id, projectId, name, discipline, tier, authorId, checkerId, approverId, state, planned, rtm, rtmTotal, comments[], checks (self, independent, coord, hse, comm) |
| Document | id, projectId, title, type, discipline, revision, suitability, state, ownerId, date, classification, history[], fileId |
| Transmittal | id, projectId, recipient, documentIds[], date, purpose, acknowledged |
| NCR | id, projectId, title, source, severity, state, ownerId, raised, due, requirement, cause, rootCause, disposition, capaId, reopenCount |
| CAPA | id, projectId, action, ownerId, due, state, effectivenessMeasure |
| Audit | id, scope, leadId, date, state, findings |
| Risk | id, projectId (ou entreprise), title, category, likelihood, consequence, ownerId, treatment, due, state |
| HseItem | id, projectId, type, title, severity, state, due |
| ChangeEvent | id, projectId, title, trigger, fee, days, state, impacts (5 booléens), notice |
| Inspection (ITP) | id, projectId, title, location, type (Hold/Witness/Review), due, state, items[{criterion, method, result}], photos[] |
| DiaryEntry | date, projectId, weather, labour, plant, note |
| Submission (portail) | id, organisation, projectId, item, type, state, due |
| Drawing | id, name, format, pages, revision, calibration, status, confidence, fields[{name, value, confidence}], fileId |
| QuantityCandidate | id, item, section, basis, value, unit, source, confidence, disposition |
| BOQ | revision, state, items[], assumptions[] |
| Email, CalendarEvent, Room, Message, ActionItem | voir module 5.15 |
| AiRun | id, useCase, context, model, promptVersion, evidence, confidence, review, timestamp |
| AuditEntry | timestamp, actorId, action, reference, detail |

**[Décision]** Liens explicites (`projectId`, `organisationId`) partout. La maquette devine parfois le lien à partir du texte ou de la discipline.

**[Décision]** Statut d'inscription calculé : `Expired` si la date est passée, `Expiring` si elle tombe dans les 60 jours, sinon `Valid`. `Expiring` autorise encore l'approbation.

## 5. Modules

Pour chaque module : contenu de l'écran, actions et règles, points d'API.

### 5.1 Executive cockpit

**Écran :** 8 indicateurs cliquables, portefeuille filtrable (tous, à risque, dépassement, qualité), carte de chaleur projet × (planning, honoraires, qualité, risque, HSE), honoraires contre prévision, 4 risques majeurs, charge par discipline.

**Règles de la carte de chaleur** (1 OK, 2 Watch, 3 Act, 4 Crit) :

| Axe | 4 | 3 | 2 | 1 |
|---|---|---|---|---|
| Planning | un jalon en retard | un jalon à risque | n/a | sinon |
| Honoraires | prévision > 105 % | prévision > 100 % | n/a | sinon |
| Qualité | NCR critique ouverte | plus d'une NCR ouverte | une NCR ouverte | aucune |
| Risque | un risque en retard | un score ≥ 12 | au moins un risque | aucun |
| HSE | élément ouvert de gravité haute | n/a | élément ouvert | aucun |

**Calculs :** pipeline pondéré = somme de valeur × probabilité (Bid/No-bid, Proposal, Submitted). Approbation au premier passage = lots approuvés ou émis / lots hors brouillon.

**API :** `GET /dashboard/summary`, `GET /dashboard/heatmap`, `GET /dashboard/heatmap/{projectId}/{axe}`, `GET /projects`, `GET /dashboard/utilisation`.

### 5.2 Tender discovery

**Écran :** alertes, 4 indicateurs, classement des appels d'offres, profil du cabinet modifiable, état des sources. Tiroir : critères, détail du score, décision.

**Critères éliminatoires :** appel ouvert et date non dépassée ; secteur hors exclusions ; province du profil ; grade CIDB requis ≤ grade du profil et même classe ; réunion obligatoire non manquée.

**Score sur 100 :**

| Critère | Poids | Valeur |
|---|---|---|
| Discipline | 30 | 1 si dans le profil, sinon 0,3 |
| Lieu | 15 | 1 si province du profil, sinon 0 |
| Éligibilité | 20 | 0 si grade insuffisant ; sinon 0,6 si une pièce du coffre est expirée ; sinon 1 |
| Montant | 10 | 1 entre min et max, sinon 0,4 |
| Capacité | 10 | 1 si au moins 1 PM et assez d'ingénieurs (4 au-delà de 20 M, sinon 2), sinon 0,5 |
| Stratégie | 10 | 1 si acheteur suivi, sinon 0,4 |
| Échéance | 5 | ≥ 14 j : 1 ; ≥ 7 j : 0,6 ; ≥ 0 j : 0,2 |

**Verdict :** géographie seule en échec = `Requires clarification` ; autre échec = `Ineligible` ; score < 60 = `Low fit` ; sinon `Recommended`. Confiance 0,9 avec au moins 3 documents, sinon 0,7.

**Décisions :** `New`, `Approved for analysis`, `Watch`, `Clarification requested`, `Rejected`. `Approved for analysis` est refusée si un critère échoue.

**API :** `GET /tenders`, `GET /tenders/{id}` (avec `match`), `POST /tenders/{id}/actions/decide`, `POST /tenders` (import manuel), `GET|PUT /profile` (le `PUT` crée une version), `GET /sources`, `POST /sources/refresh`, `GET /alerts`, `POST /alerts/acknowledge`.

### 5.3 Readiness assessment

**Écran :** score, statut, matrice des exigences (statut modifiable), documents figés, écarts, coffre de conformité, questions au client, approbations.

**Score :** exigences couvertes / total × 70 ; + 15 sans écart critique ouvert ; + 15 si toutes les questions ont une réponse, sinon + 5.

**Statut :** `Superseded` après addenda ; `Ready for bid` avec 4 approbations et aucun écart critique ; `Needs clarification` si une exigence l'exige ; sinon `Conditionally ready`.

**Création de projet** (seulement `Ready for bid`) : projet au jalon G3, honoraires = 12 % de la valeur, jalons issus du WBS, écarts ouverts repris en risques, salon de discussion, charte en document.

**API :** `GET /readiness`, `POST /tenders/{id}/readiness` (génération, réponse `202` puis suivi), `GET /readiness/{id}`, `PATCH /readiness/{id}/requirements/{reqId}`, `POST /readiness/{id}/gaps/{gapId}/actions/resolve`, `POST /readiness/{id}/questions/{qId}/answer`, `POST /readiness/{id}/actions/approve`, `POST /readiness/{id}/actions/create-project`, `GET /vault`, `POST /vault/{id}/renewal`.

### 5.4 Opportunity & proposal

**Écran :** pipeline filtrable, entonnoir par valeur. Tiroir : 4 vérifications (conflit, intégrité, éligibilité, capacité), note sur 30.

| De | Action | Vers | Condition |
|---|---|---|---|
| Bid/No-bid | approve-bid | Proposal | 4 vérifications et note ≥ 18 |
| Bid/No-bid | no-bid | Lost | |
| Proposal | submit | Submitted | la proposition est figée |
| Submitted | record-award | Awarded | crée un projet au jalon G2 |
| Submitted | record-loss | Lost | probabilité 0 |

**API :** `GET|POST /opportunities`, `GET|PATCH /opportunities/{id}`, `POST /opportunities/{id}/actions/{nom}`.

### 5.5 Project control centre

**Écran :** bandeau des jalons G0 à G11, preuves du jalon, jalons datés, courbe de consommation, onglets risques, changements, décisions, équipe.

**Jalons :** G0 Pursue, G1 Submit bid, G2 Accept appointment, G3 Mobilise, G4 Concept, G5 Preliminary, G6 Detailed design, G7 Tender, G8 Award, G9 Construction, G10 Handover, G11 Close.

**Passage de jalon :** jalon courant seulement, toutes les preuves cochées. Pour G6, en plus : tous les lots approuvés ou émis, et aucun approbateur à inscription expirée sur un lot en attente. Les listes de preuves (G4, G6, G9 et liste par défaut) sont reprises de `GATE_EVIDENCE`.

**API :** `GET /projects/{id}`, `GET /projects/{id}/gates`, `PUT /projects/{id}/gates/{n}/evidence/{i}`, `POST /projects/{id}/gates/{n}/actions/pass`, `GET /projects/{id}/burn`, `GET /projects/{id}/decisions`.

### 5.6 Design control

**Écran :** 4 indicateurs, lots filtrables par état, ancienneté des revues. Tiroir : chaîne de revue, commentaires.

| De | Action | Vers | Condition |
|---|---|---|---|
| Draft | submit | Submitted | auto-contrôle fait |
| Submitted | start-review | In Review | |
| In Review | approve | Approved | 5 contrôles, aucun commentaire ouvert, vérificateur ≠ auteur (tiers A et B), inscription valide |
| In Review | request-changes | Changes Required | au moins un commentaire **[Décision]** |
| Changes Required | resubmit | Submitted | aucun commentaire ouvert |
| Approved | issue | Issued | crée un bordereau |
| Issued | revise | Draft | contrôles remis à zéro, événement de changement créé |

Approbateur expiré : action `assign-substitute`, tracée. Aucun commentaire n'est supprimé.

**API :** `GET /packages`, `GET /packages/{id}`, `PUT /packages/{id}/checks/{nom}`, `GET|POST /packages/{id}/comments`, `POST /packages/{id}/comments/{cid}/resolve`, `POST /packages/{id}/actions/{nom}`.

### 5.7 Drawings & BOQ

**Écran :** liste des plans, aperçu avec zones de preuve, champs extraits, quantités proposées, métré.

**Règles :** acceptation refusée sous 70 % de confiance (saisie manuelle) ; acceptation groupée à partir de 90 % ; métré générable quand plus rien n'est en attente et qu'au moins une ligne est retenue ; approbation par `qs` ; chaque régénération crée une révision.

**[Décision]** La correction d'une quantité est saisie par l'utilisateur. La maquette l'invente.

**API :** `GET|POST /drawings`, `GET /drawings/{id}`, `POST /drawings/{id}/actions/calibrate`, `GET /quantities`, `POST /quantities/{id}/actions/{accept|edit|reject}`, `GET /boq`, `POST /boq`, `POST /boq/{rev}/actions/approve`, `GET /boq/{rev}/export`.

### 5.8 My work

**Écran :** file de tâches du rôle et du projet, case « fait », ouverture de la fiche.

La file est calculée par le serveur à partir de l'état des fiches (changements à décider, lots à revoir, NCR, inspections, documents, etc.).

**API :** `GET /me/tasks?projectId=`, `PUT /me/tasks/{id}/done`.

### 5.9 Quality hub

**Écran :** 4 indicateurs, registre des NCR, causes, CAPA, programme d'audit, revue de direction, KPI.

**Cycle NCR :** Identified, Contained, Classified, Assigned, Root cause, Action proposed, Action approved, Implemented, Verification, Closed.

- Disposition saisie à `Contained` : Rework, Repair, Accept-as-is, Reject, Replace.
- Analyse de cause obligatoire pour quitter `Root cause`.
- CAPA créée à l'entrée dans `Action proposed`, `Verified` à la clôture.
- Échéance : date d'ouverture + 14 jours.
- `reopen` depuis `Verification` ou `Closed` : retour à `Root cause`, historique conservé.

**API :** `GET|POST /ncrs`, `GET /ncrs/{id}`, `PATCH /ncrs/{id}` (disposition, cause), `POST /ncrs/{id}/actions/{advance|reopen}`, `GET /capas`, `GET|POST /quality/audits`, `GET /quality/kpis`, `GET /quality/management-review`.

### 5.10 CDE console

**Écran :** compteur par état, registre, bordereaux. Tiroir : métadonnées, historique, transitions.

| De | Vers possibles |
|---|---|
| Working draft | Internal review |
| Internal review | Approved, Client review, Working draft |
| Client review | Approved, Working draft |
| Approved | Issued for Tender, Issued for Construction, nouvelle révision |
| Issued for Tender | nouvelle révision |
| Issued for Construction | As-built / record, nouvelle révision |
| As-built / record, Superseded | lecture seule |

À l'approbation, une révision `P..` devient `C01` et un code `S..` devient `A1`. Toute émission crée un bordereau. Une nouvelle révision conserve l'ancienne en `Superseded`.

**API :** `GET|POST /documents`, `GET /documents/{id}`, `POST /documents/{id}/actions/{nom}`, `GET /documents/{id}/history`, `GET|POST /transmittals`, `POST /transmittals/{id}/acknowledge`.

### 5.11 Field app

**Écran :** vue téléphone avec inspections, journal de chantier, synchronisation.

**Règles :** signature seulement quand chaque critère est Pass ou Fail. Un échec crée une NCR (`Major` pour un point d'arrêt, sinon `Minor`) et le point n'est pas libéré. Hors ligne, la saisie est mise en file sur l'appareil (IndexedDB) puis envoyée avec sa clé d'idempotence.

**[Décision]** Photos réelles par sélecteur de fichier. L'état d'une inspection échouée est `Failed`, pas `Completed`.

**API :** `GET /inspections?assignedTo=me`, `PATCH /inspections/{id}/items/{i}`, `POST /inspections/{id}/photos`, `POST /inspections/{id}/actions/submit`, `GET|POST /diary`.

### 5.12 Commercial control

**Écran :** 4 indicateurs, changements, budget et prévision, factures, registre des obligations.

**Cycle :** Logged, Screened, Impact assessed (5 impacts évalués), Submitted, Approved (dans la limite de délégation), Implemented, Verified. Un rejet depuis `Submitted` renvoie à `Logged`.

Référence = honoraires d'origine + changements approuvés. CPI = valeur acquise / coût réel. La référence d'origine est conservée.

**[Décision]** La prévision est fournie par le serveur ; la formule de la maquette (90 % des changements) est abandonnée.

**API :** `GET|POST /changes`, `GET|PATCH /changes/{id}`, `POST /changes/{id}/actions/{nom}`, `GET /projects/{id}/finance`, `GET /projects/{id}/invoices`, `GET /projects/{id}/obligations`, `GET|PUT /delegation-limits`.

### 5.13 Risk, HSE & compliance

**Écran :** matrice 5 × 5 filtrante, registre, HSE et environnement, matrice de conformité sud-africaine, inscriptions.

**Règles :** score = vraisemblance × conséquence (≥ 15 Critical, ≥ 10 High, ≥ 5 Medium, sinon Low). `treatment-verified` clôt le risque. `rebaseline` exige une date et un motif. Une clôture HSE exige une preuve jointe.

**API :** `GET|POST /risks`, `PATCH /risks/{id}`, `POST /risks/{id}/actions/{nom}`, `GET /hse`, `POST /hse/{id}/actions/close`, `GET /compliance`, `GET /people`, `POST /people/{id}/renewal`.

### 5.14 External portal

**Écran :** soumissions de l'organisation et documents publiés.

**Règles :** pour un compte `client`, l'API ne renvoie que les données de l'organisation du jeton ; les rôles internes voient toutes les organisations en lecture seule. Documents visibles : projet de l'organisation, classification `Client`, état parmi Client review, Approved, Issued for Tender, Issued for Construction, As-built.

| De | Action | Vers |
|---|---|---|
| Awaiting client review | accept | Accepted |
| Awaiting client review | return | Returned, revise & resubmit |
| Returned, Open (response due) | resubmit | Awaiting client review |

**[Décision]** Une resoumission revient en attente de revue ; la maquette la laisse dans un état sans issue.

**API :** `GET|POST /portal/submissions`, `POST /portal/submissions/{id}/actions/{nom}`, `GET /portal/documents`.

### 5.15 Communications hub

**Écran :** mail (dossiers, classement par contexte, rédaction, réponse, brouillon, modèles), calendrier mensuel, chat par salon, fil d'activité, actions, connecteurs.

**Règles :** mail, message et événement se rattachent à un appel d'offres ou un projet ; chacun peut devenir une action. Aucun envoi réel en démonstration.

**API :** `GET|POST /emails`, `POST /emails/{id}/actions/{file|read}`, `GET|POST /events`, `GET /rooms`, `GET|POST /rooms/{id}/messages`, `POST /rooms/{id}/decisions` (épingler un message comme décision), `GET|POST /actions`, `POST /actions/{id}/actions/complete`, `GET /activity`, `GET|PUT /hub/connectors`.

### 5.16 Administration

**Écran :** pile technique, workflows BPMN/DMN (lecture), connecteurs (avec coupure d'urgence), traitements IA, modèles, rôles et délégations, intégrations, journal d'audit, environnements et objectifs non fonctionnels.

**API :** `GET /admin/workflows`, `POST /sources/{id}/actions/{enable|disable}`, `GET /admin/ai-runs`, `GET /admin/templates`, `GET /admin/roles`, `GET /admin/integrations`, `GET /audit`, `GET /admin/environments`.

## 6. Défauts de la maquette à ne pas reproduire

1. Date du jour figée au 2026-10-06. L'API factice fournit une date de démonstration unique et configurable (`GET /session`), pour que les données d'exemple restent cohérentes.
2. KPI écrits en dur (délai de clôture, rework, charge, synchronisation mobile). Ils viennent de l'API.
3. Identifiants calculés à partir de la longueur des listes. Le serveur les attribue.
4. Valeurs inventées à la création (changement à 120 000, lead à 1 000 000). Utiliser des formulaires.
5. Actions figées sur des identifiants précis (substitut `u1`, addenda sur `T-2026-1183`, renouvellement du coffre).
6. Limites CIDB « illustratives » : à présenter comme telles.

## 7. Lots de réalisation

1. **Socle :** projet, routage, thème, navigation, client API, MSW, connexion et rôles, tiroir, tableaux, audit.
2. **Réalisation :** Project control, Design control, CDE, My work.
3. **Assurance :** Quality, Risk, Commercial, Executive cockpit.
4. **Gagner des affaires :** Tender, Readiness, Opportunity.
5. **Terrain et externe :** Field app hors ligne, Portail.
6. **Reste :** Drawings & BOQ, Communications, Administration.

**Un lot est terminé** quand ses écrans passent par l'API, ses règles de blocage sont testées dans l'API factice, et ses points d'API figurent dans `api/openapi.yaml`.
