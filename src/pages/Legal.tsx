import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export const LEGAL_VERSION = '2026-12-28-provisoire'

function ProvisionalNotice() {
  return (
    <p className="subpage-lead">
      Version provisoire ({LEGAL_VERSION}). Ce document est publié pour permettre
      l’ouverture technique du service membre. Il doit être relu et validé par les
      responsables de HUMANET FOUNDATION avant toute exploitation réelle.
    </p>
  )
}

export function TermsPage() {
  return (
    <div className="subpage-shell legal-page">
      <Link className="back-link" to="/">
        <ArrowLeft size={16} aria-hidden="true" /> Retour à l’accueil
      </Link>
      <span className="subpage-label">MENTIONS LÉGALES</span>
      <h1>Conditions d’utilisation</h1>
      <ProvisionalNotice />

      <section>
        <h2>1. Objet</h2>
        <p>
          Ces conditions encadrent l’utilisation du site de HUMANET FOUNDATION et
          de l’espace membre. L’espace membre permet de créer un compte, de
          confirmer son adresse électronique, de déposer une candidature au
          programme PDHF et de suivre son parcours.
        </p>
      </section>
      <section>
        <h2>2. Compte personnel</h2>
        <p>
          Chaque personne crée un seul compte avec des informations exactes et à
          jour. Le mot de passe est personnel et confidentiel. Le compte est
          réservé à la personne inscrite. Toute utilisation frauduleuse doit être
          signalée aux responsables.
        </p>
      </section>
      <section>
        <h2>3. Parrainage et réseau</h2>
        <p>
          Un code de parrainage peut être saisi à l’inscription. Le réseau affiché
          dans l’espace membre est informatif : il présente les filleuls par
          génération, un grade et des badges. Aucune commission, aucun paiement et
          aucun gain ne sont calculés ni promis automatiquement.
        </p>
      </section>
      <section>
        <h2>4. Candidature et accès</h2>
        <p>
          Le dépôt d’une candidature ne vaut pas admission. Les décisions
          appartiennent aux responsables du programme. Les accès SAVE, SCI-DI et
          COPRO-HI sont attribués manuellement. Les critères de validation et de
          financement restent à définir par les responsables.
        </p>
      </section>
      <section>
        <h2>5. Contenus et comportement</h2>
        <p>
          Les contenus publiés dans les espaces de travail doivent être licites et
          respectueux. Les responsables peuvent retirer un accès ou un contenu en
          cas d’usage contraire à ces conditions.
        </p>
      </section>
      <section>
        <h2>6. Disponibilité et modification</h2>
        <p>
          Le service peut être interrompu ou fermé, notamment pour maintenance ou
          mise à jour. Une nouvelle version de ces conditions peut être publiée.
          Un nouvel accord est alors demandé avant de poursuivre.
        </p>
      </section>
      <section>
        <h2>7. Droit applicable</h2>
        <p>
          Les mentions d’identification de l’éditeur, le droit applicable et les
          modalités de règlement des litiges restent à compléter par HUMANET
          FOUNDATION.
        </p>
      </section>
      <p>
        Voir aussi la <Link to="/politique-confidentialite">politique de confidentialité</Link>.
      </p>
    </div>
  )
}

export function PrivacyPage() {
  return (
    <div className="subpage-shell legal-page">
      <Link className="back-link" to="/">
        <ArrowLeft size={16} aria-hidden="true" /> Retour à l’accueil
      </Link>
      <span className="subpage-label">MENTIONS LÉGALES</span>
      <h1>Politique de confidentialité</h1>
      <ProvisionalNotice />

      <section>
        <h2>1. Données collectées</h2>
        <p>
          À la création du compte : nom, prénom, date de naissance, pays, ville,
          adresse électronique, téléphone, mot de passe et versions des documents
          acceptés. À l’utilisation du service : candidature au PDHF, code de
          parrainage éventuel, réponses aux exercices, projets et tâches des
          espaces de travail, et journaux d’accès et de modification.
        </p>
      </section>
      <section>
        <h2>2. Finalités</h2>
        <p>
          Ces données servent à authentifier le membre, gérer son compte et sa
          candidature, suivre son parcours et assurer la sécurité du service. Elles
          ne servent à aucun paiement ni à aucune commission automatique.
        </p>
      </section>
      <section>
        <h2>3. Hébergement et prestataires</h2>
        <p>
          Les comptes et les données sont stockés dans un projet Supabase
          (authentification et base PostgreSQL). Le site est hébergé sur un serveur
          dédié. Les journaux techniques du serveur servent au diagnostic et à la
          sécurité.
        </p>
      </section>
      <section>
        <h2>4. Accès et confidentialité</h2>
        <p>
          Chaque membre accède uniquement à ses propres informations. Les
          responsables autorisés accèdent aux candidatures et aux journaux dans le
          cadre de leurs fonctions. Les cookies de session sont techniques et
          servent uniquement à maintenir la connexion.
        </p>
      </section>
      <section>
        <h2>5. Conservation</h2>
        <p>
          Les données sont conservées pendant la durée d’activité du compte et
          selon la politique de conservation à valider. La durée exacte reste à
          préciser par HUMANET FOUNDATION.
        </p>
      </section>
      <section>
        <h2>6. Droits des personnes</h2>
        <p>
          Toute personne peut demander l’accès, la rectification ou la suppression
          de ses données. Les coordonnées du responsable de traitement restent à
          publier par HUMANET FOUNDATION.
        </p>
      </section>
      <section>
        <h2>7. Modification</h2>
        <p>
          Une nouvelle version de cette politique peut être publiée. Un nouvel
          accord est alors demandé avant de poursuivre l’utilisation du service.
        </p>
      </section>
      <p>
        Voir aussi les <Link to="/conditions-utilisation">conditions d’utilisation</Link>.
      </p>
    </div>
  )
}
