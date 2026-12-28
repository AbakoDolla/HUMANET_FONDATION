# HUMANET FOUNDATION

Site web responsive de l'écosystème HUMANET, réalisé à partir du cahier
des charges et des références visuelles fournis. L'interface est en français ;
les logos officiels restent inchangés.

## Démarrage

Prérequis : Node.js 22.12 ou plus récent et pnpm.

```powershell
pnpm install
pnpm dev
```

Le serveur affiche l'adresse locale à ouvrir. Sans configuration supplémentaire,
le portail membre est **fermé** et ne collecte aucune donnée. `pnpm dev`
exécute également l'API locale. `pnpm build` vérifie les types du site et de
l'API, puis produit l'interface statique ; Vercel assemble les fonctions lors
du déploiement. `pnpm preview` ne sert que l'interface statique, sans API.
`pnpm test` exécute aussi les tests de la présentation publique.

L'application est une SPA React, TypeScript et Vite. Elle utilise Tailwind CSS,
des composants shadcn/Base UI, TanStack Router et Three.js. Les fonctions
Node.js dans `api/` sont adaptées à Vercel ; elles utilisent Supabase Auth et
PostgreSQL pour l'authentification et le stockage durable. Les jetons de session
sont conservés dans des cookies `HttpOnly`, `SameSite=Lax` et `Secure` en HTTPS.
Les écritures vérifient l'origine et sont validées côté serveur et en base.

## Parcours membre et candidature

Lorsque le service est configuré et ouvert, le visiteur crée un compte avec les
champs demandés au cahier des charges : nom, prénom, date de naissance, pays,
ville, adresse électronique, téléphone, mot de passe et acceptation des
conditions. Le sexe n'est pas demandé, le cahier ne le prévoyant que si
nécessaire. Après confirmation de l'adresse électronique, il peut se connecter,
consulter son identifiant HUMANET et ses informations, déposer une candidature
au PDHF et suivre son statut. Une seule candidature est autorisée par compte ;
son dépôt ne vaut pas admission. Le cahier ne définit pas d'autres champs de
candidature : ce premier dossier utilise donc les informations du profil.

Les statuts possibles sont `soumise`, `en_cours`, `acceptee` et `refusee`.
Les membres ne peuvent ni consulter les dossiers d'autrui, ni modifier leur
statut. Une modification des versions des documents exige un nouvel accord
avant une candidature ou l'utilisation des autres espaces.

## Parcours, projets et communication

Lorsque le portail est configuré et ouvert, les responsables explicitement
autorisés peuvent consulter les candidatures, enregistrer leurs décisions,
attribuer ou retirer les accès SAVE, SCI-DI et COPRO-HI et enregistrer les
validations des onze premières étapes. Ils doivent vérifier eux-mêmes les
critères du programme : aucune admission, progression ou autorisation n'est
accordée automatiquement. La douzième étape, liée au suivi financier, reste
fermée.

Les membres autorisés peuvent consulter les ressources textuelles publiées pour
SAVE ou SCI-DI et enregistrer, modifier et organiser leurs propres projets et
tâches dans COPRO-HI. Les responsables du programme voient une liste des
projets, sans accès à leur contenu détaillé. Les responsables de communication
peuvent publier ou retirer des ressources et des annonces aux membres.

Dans SAVE, un responsable doté du privilège `programme` peut publier ou
retirer des exercices pratiques et des tests d'aptitudes textuels, consulter
les réponses et enregistrer des appréciations. Ce même privilège permet de
publier et retirer des exercices d'application textuels dans SCI-DI et d'en
apprécier les réponses. Les exercices et les réponses des deux espaces sont
distincts : l'accès à SAVE n'accorde pas l'accès à SCI-DI, ni inversement.
Chaque membre autorisé peut déposer plusieurs réponses, consulter uniquement
ses propres dépôts et appréciations et suivre le nombre de réponses évaluées ;
SCI-DI indique aussi le nombre d'exercices auxquels il a répondu.

Les réponses déjà déposées restent consultables après le retrait d'un exercice ;
aucun nouveau dépôt n'est alors possible. Retirer l'accès à un espace suspend
sa consultation et les dépôts sans supprimer l'historique, qui redevient
accessible si l'autorisation est rétablie. Les appréciations ne valident aucune
étape et n'accordent aucun crédit ou financement. Les critères de validation
et de financement restent à définir par les responsables.

Aucun exercice, ressource, annonce, donnée de membre ou critère de progression
n'est fourni par défaut. La publication des exercices est immédiate ; leur
programmation à une date future, les objectifs et rapports de performance
avancés, les autres portails, les pièces jointes, les attestations, la
messagerie et les notifications automatiques restent indisponibles.

Les données sont conservées dans PostgreSQL ; chaque accès et chaque
modification sont vérifiés côté serveur et dans des fonctions PostgreSQL.
Les opérations du parcours, des projets et des publications sont journalisées
sans enregistrer le contenu des dossiers. La consultation administrative des
candidatures est également tracée. Ces journaux et la gestion manuelle des
privilèges PostgreSQL doivent être soumis à une politique de conservation et
de contrôle validée avant exploitation.

## Configuration du service membre

**Aucun projet Supabase, fournisseur de courrier ou document juridique n'est
fourni ou configuré par ce dépôt.** Ne pas ouvrir le service aux données réelles
avant validation des conditions d'utilisation, de la politique de
confidentialité et des obligations applicables, y compris les conditions
d'adhésion et du PDHF, la durée de conservation et les droits des personnes.

1. Créer un projet Supabase **dédié à cet environnement**, avec des sauvegardes
   et une politique de sécurité adaptées. La migration ajoute un déclencheur
   sur `auth.users` : elle ne doit pas être appliquée à un projet partagé ou
   contenant déjà d'autres modes d'inscription. Appliquer dans l'ordre
   `supabase/migrations/20261116000000_member_portal.sql`, puis
   `supabase/migrations/20261119000000_workspace.sql`, puis
   `supabase/migrations/20261122000000_save_evaluations.sql`, puis
   `supabase/migrations/20261122010000_scidi_evaluations.sql`, puis
   `supabase/migrations/20261123000000_network_badges.sql` (réseau de parrainage,
   grades et badges), avec un compte administrateur PostgreSQL. Cette dernière migration conserve les données et
   les fonctions SAVE existantes et ajoute la séparation des deux espaces dans
   leur stockage commun. L'extension `pgcrypto` doit être installée dans le
   schéma `extensions`. Appliquer la nouvelle migration avant de mettre en
   service le serveur correspondant. Sur une nouvelle installation, le portail
   reste fermé après les migrations ; une base existante conserve son état.
2. Dans Supabase Auth, activer la connexion par adresse électronique et mot de
   passe, **exiger la confirmation de l'adresse**, configurer le courrier
   sortant, les limites de débit et une politique de mot de passe d'au moins
   12 caractères. Configurer aussi une limitation de débit par client sur les
   requêtes `POST /api/portal` au niveau de Vercel/WAF : les appels Auth étant
   effectués côté serveur, les limites Supabase peuvent autrement s'appliquer à
   l'adresse du serveur plutôt qu'à chaque visiteur. Désactiver les autres
      méthodes d'inscription non prises en charge. Ajouter les URL `APP_URL/api/confirm`
   et `APP_URL/api/confirm?flow=recovery` (ou le motif `APP_URL/api/confirm*`) aux
   URL de redirection autorisées et vérifier que le modèle de confirmation utilise
   le lien Supabase de confirmation. Le second lien sert au rétablissement du mot
   de passe. Le lien
   PKCE doit être ouvert dans le même navigateur que celui utilisé pour
   l'inscription.
3. Créer un secret aléatoire de 32 octets sous forme de 64 caractères
   hexadécimaux minuscules, par exemple avec
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
   Conserver ce secret hors du dépôt et des journaux ; ne pas réutiliser une
   clé entre environnements.
4. Copier `.env.example` vers `.env.local` pour le développement et renseigner
   `APP_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `PORTAL_SIGNING_SECRET`.
   `APP_URL` est l'origine exacte utilisée par le navigateur, sans chemin :
   HTTPS en production ou `http://localhost:5173` en local. Utiliser uniquement
   la clé Supabase publiable (`sb_publishable_…`) ou l'ancienne clé JWT `anon`,
   **jamais** une clé `service_role` ou `sb_secret`. Le secret de signature ne
   doit jamais être exposé au navigateur ni préfixé par `VITE_`.
5. Après publication et validation des documents HTTPS, renseigner leurs URL,
   leurs versions et **le même secret** dans `private.portal_settings`, puis
   ouvrir la ligne. Exécuter uniquement après remplacement des paramètres :

   ```sql
   update private.portal_settings
   set terms_url = '<URL_HTTPS_CONDITIONS>',
       privacy_url = '<URL_HTTPS_CONFIDENTIALITE>',
       terms_version = '<VERSION_CONDITIONS>',
       privacy_version = '<VERSION_CONFIDENTIALITE>',
       signing_secret = decode('<SECRET_HEXADECIMAL>', 'hex'),
       is_open = true
   where singleton;
   ```

   Les responsables doivent pouvoir consulter ces documents. Si leur contenu
   change, publier les nouvelles versions et mettre à jour les deux numéros
   dans cette table. La configuration SQL doit rester accessible uniquement
   aux administrateurs autorisés.
6. Après avoir vérifié l'ensemble des prérequis juridiques, de sécurité et
   d'exploitation ci-dessus, définir `PORTAL_ENABLED=true` et
   `PORTAL_READINESS_CONFIRMED=true`, redémarrer le serveur ou redéployer,
   puis vérifier `GET /api/portal?action=config` : la réponse doit indiquer
   `available: true`. L'absence de confirmation explicite, une clé manquante
   ou différente de celle de la base, l'absence de documents, une confirmation
   électronique désactivée ou une erreur de service maintiennent le parcours
   fermé. Tester l'inscription,
   le message de confirmation, la connexion, la candidature, la déconnexion et
   l'isolation de deux comptes avec des données de test avant toute ouverture
   réelle. Vérifier également la publication dans SAVE et SCI-DI, le dépôt et
   l'évaluation, les refus d'accès, l'isolation des deux espaces et le retrait
   d'un exercice et d'un accès.

### Autoriser les responsables

Les privilèges administratifs ne sont jamais accordés par l'inscription ni
par le navigateur. Après création et confirmation du compte d'un responsable
autorisé, un administrateur PostgreSQL peut lui attribuer séparément
`programme` et/ou `communication`, après vérification de son identité et de
ses responsabilités. Remplacer les paramètres ci-dessous ; ne jamais publier
de vrais identifiants dans le dépôt :

```sql
insert into private.workspace_permissions (user_id, permission)
select id, '<programme_ou_communication>'
from auth.users
where id = '<UUID_DU_RESPONSABLE>'::uuid and email_confirmed_at is not null
on conflict do nothing;
```

Le privilège `programme` donne accès aux coordonnées des candidats, aux
décisions, aux autorisations des trois espaces, aux validations du parcours,
à la liste des projets et à la publication et l'évaluation des exercices SAVE
et SCI-DI, y compris la consultation des réponses des membres. `communication`
permet de publier et retirer les ressources et annonces, mais pas de gérer les
exercices ni les appréciations. Révoquer un privilège en supprimant la ligne
correspondante de `private.workspace_permissions` avec un compte PostgreSQL
autorisé. Journaliser et contrôler séparément ces interventions directes en
base. Le retrait d'un accès à COPRO-HI suspend la consultation et la
modification des projets par le membre sans les supprimer.

Les membres peuvent aussi demander un nouveau mot de passe ou un nouveau courriel
 de confirmation depuis la page de connexion. Le lien de réinitialisation est
 valable selon la durée configurée dans Supabase Auth.

### Réseau MLM, grade et badges

Chaque compte peut être rattaché à un parrain au moment de l'inscription : le
formulaire accepte un code HUMANET facultatif, également prérempli par un lien
`/inscription?parrain=HUM-...`. Le parrain doit être un compte confirmé. Le tableau
de bord membre affiche le code et le lien de parrainage, le parrain, les filleuls
par génération de +H1G à +H9G, le total du réseau et le grade (`Candidat`,
`Participant PDHF`, `Membre`, `Ambassadeur`). Les badges sont calculés à partir
des données réelles du membre : compte confirmé, candidature, admission, accès
SAVE, SCI-DI et COPRO-HI, projets, étapes validées et présence d'un réseau. Le
réseau est informatif : aucune commission, aucun paiement et aucun gain ne sont
calculés automatiquement. Les règles financières éventuelles restent soumises à
validation juridique.

Pour fermer à nouveau le service, définir `PORTAL_ENABLED=false`,
`PORTAL_READINESS_CONFIRMED=false` et
`is_open=false` dans `private.portal_settings`. Une session existante peut
être déconnectée depuis l'espace membre tant que la configuration du service
d'authentification reste disponible. La fermeture ne supprime pas les données
déjà enregistrées : leur suppression relève des procédures de conservation
et des droits des personnes. Le rétablissement de mot de passe, le renvoi
automatique du courriel, la gestion des suppressions et une authentification
renforcée pour les responsables restent à prévoir avant une exploitation
autonome.

## Déploiement sur un VPS avec le script

Le fichier `server/index.ts` sert l'interface compilée (`dist`) et les deux routes
`/api/portal` et `/api/confirm` sur un seul port Node. Il remplace les fonctions
Vercel pour un hébergement classique. Le script `deploy/vps-deploy.sh` installe
Node.js, pnpm, Nginx et le service systemd, compile le projet et configure le
reverse proxy. Il cible Ubuntu ou Debian avec un accès `sudo`.

1. Copier le projet sur le VPS, puis créer `.env.production` à partir de
   `.env.example` et renseigner `APP_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `PORTAL_SIGNING_SECRET`, `PORTAL_ENABLED` et `PORTAL_READINESS_CONFIRMED`.
   `APP_URL` doit être l'adresse publique HTTPS du VPS, sans chemin.
2. Lancer le script depuis la racine du projet :

   ```bash
   sudo bash deploy/vps-deploy.sh
   ```

   Pour activer automatiquement HTTPS avec Let's Encrypt :
   `sudo LETSENCRYPT_EMAIL=vous@exemple.org bash deploy/vps-deploy.sh`.
3. Le script affiche les contrôles à faire avant ouverture : appliquer toutes les
   migrations Supabase, autoriser les URL de retour dans Supabase Auth, renseigner
   `private.portal_settings`, puis passer `PORTAL_ENABLED=true` et
   `PORTAL_READINESS_CONFIRMED=true` dans `/opt/humanet/.env.production` et
   redémarrer le service (`sudo systemctl restart humanet`).

Pour un essai local du serveur après `pnpm build` :
`node --env-file=.env.local server/index.ts`. Sur un VPS, le script utilise
`/opt/humanet` par défaut ; `APP_DIR` et `PORT` peuvent être remplacés.

## Vérification locale

`pnpm test` exécute des tests sur une base PostgreSQL locale éphémère
(PGlite) et sur l'API avec un fournisseur d'authentification simulé ; aucune
donnée réelle ni aucun compte externe n'est utilisé. Ils couvrent notamment
les autorisations SAVE et SCI-DI, l'isolation des espaces et des réponses, le
retrait d'accès, les évaluations, la migration des données SAVE et les états
fermés. `pnpm build` vérifie les types et compile l'interface. Ces tests ne
remplacent pas un essai de bout en bout avec **votre**
projet Supabase, votre configuration de courrier et un déploiement Vercel
avant mise en production.

## Déploiement sur Vercel

Vercel détecte le projet Vite et utilise `pnpm build` pour produire le dossier
`dist`. Les fonctions `api/portal.ts` et `api/confirm.ts` sont déployées comme
fonctions Vercel. `vercel.json` sert d'abord les fonctions et fichiers
existants, puis redirige les autres pages vers `index.html` ; les routes API
inconnues ne sont pas redirigées vers la SPA.

Configurer les variables de la section précédente côté serveur dans chaque
environnement Vercel concerné, avec son origine exacte et son propre projet
Supabase. Ne pas activer les aperçus sur une URL différente de `APP_URL` ni
partager une base de production avec des tests. Les fichiers locaux, secrets
et dépendances installées sont exclus du dépôt et du déploiement. Un simple
déploiement ne suffit pas à ouvrir le service.

## Périmètre du prototype

- Accueil institutionnel, navigation avec les neuf entités et mise en page aérée.
- Présentation de l'équipe fondatrice et des projets SUN-Pi et Tension Energy,
  avec leurs visuels et plans fournis. Les documents sont indicatifs ; la
  réalisation, l'avancement et les caractéristiques restent à confirmer.
- Pages de présentation des neuf entités, avec leur rôle et les services prévus
  dans le cahier des charges.
- Présentation du PDHF, des centres CFHF et CDHF et des douze étapes prévues
  pour le participant.
- Schéma de l'architecture prévue : accès central, centres, entités et services
  transversaux, niveaux d'accès et cinq phases de développement.
- Globe 3D interactif sur les appareils compatibles, avec alternative statique
  sur mobile, en cas d'erreur ou si les animations réduites sont demandées.
- Logos découpés sans redessin depuis la fiche visuelle fournie. Le logo officiel
  HTEL n'était pas présent : son emplacement est identifié comme provisoire.

Ce projet **n'est pas encore une plateforme de production**. Les espaces
décrits ci-dessus ne peuvent être ouverts qu'après configuration et validation.
Le SSO entre de futurs services externes, les portails non mentionnés,
les actualités publiques, les notifications et les opérations financières ne
sont pas encore développés. Les actions correspondantes expliquent leur
indisponibilité et ne collectent pas de données.
Les coordonnées, liens sociaux, partenaires, mentions légales et contenus
éditoriaux restent à fournir et à valider.

Les services MINDCOIN, financiers, d'investissement et de télécommunication ne
sont pas activés. Leur nature juridique, leurs conditions et les autorisations
applicables doivent être validées avant tout déploiement. La mise en service des
cartes SIM HTEL nécessite notamment un partenariat avec un opérateur agréé.
Le cahier des charges utilise le nom « H · TRADE », tandis que le logo fourni
indique « H+ TRADE » ; les deux références sont conservées en attendant confirmation.

Les fichiers d'origine des logos, idéalement en haute résolution et avec fond
transparent lorsque disponible, doivent remplacer les découpes de
`public/assets/logos` avant une mise en production. Ne pas inventer le logo HTEL.

## Sources des visuels

- Logos, image de la bannière finale et illustration du programme : références
  fournies par le client.
- Portraits de l'équipe et visuels et plans de SUN-Pi et Tension Energy :
  documents fournis par le client pour la présentation des projets.
- Texture terrestre : [exemple Three.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/land_ocean_ice_cloud_2048.jpg),
  basé sur les images [Blue Marble de la NASA](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/).
- Photographies d'illustration provenant d'Unsplash :
  [collaboration](https://images.unsplash.com/photo-1531482615713-2afd69097998),
  [études](https://images.unsplash.com/photo-1523240795612-9a054b0db644),
  [technologie](https://images.unsplash.com/photo-1519389950473-47ba0277781c)
  et [recherche](https://images.unsplash.com/photo-1532187863486-abf9dbad1b69).
  Ces photos sont illustratives et ne représentent pas des membres ou projets
  identifiés de la fondation.
