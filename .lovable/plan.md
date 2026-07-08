
# Studio OS — Plan de construction V1

Application tout-en-un pour ton activité créative. Direction visuelle **Warm creative** (beige `#f5f1ea`, noir `#1c1917`, terracotta `#c2410c`, taupe `#78716c`), typographie éditoriale serif + sans, coins doux, ambiance studio haut de gamme.

## Réalité de périmètre

Tu as choisi "tout d'un coup". Je veux être direct : livrer les 18 modules avec la profondeur décrite (chat temps réel, visio, signature électronique complète, comparaison de versions visuelle, sync Indy, moteur d'automatisation type Zapier…) représente **plusieurs semaines de travail**. En une itération je peux livrer un **socle fonctionnel large** : toutes les entités existent, toutes les pages existent, les workflows principaux fonctionnent, et les fonctionnalités les plus lourdes (visio native, comparaison visuelle de versions, signature légale certifiée, OCR de factures) restent en placeholders documentés à activer ensuite.

Si tu préfères la **profondeur** plutôt que la largeur, dis-le et je resserre sur 5-6 modules ultra-aboutis.

## Stack

- TanStack Start + React 19 + Tailwind v4
- Lovable Cloud (Postgres + Auth + Storage)
- Rôles via table `user_roles` séparée + fonction `has_role` (sécurité)
- Resend via connector pour emails
- Indy : stockage des factures + export CSV (pas d'API publique stable)
- Signature électronique : workflow interne + audit trail (V1), intégration DocuSign/Yousign en V2

## Phase 0 — Fondations (turn 1)

1. Direction visuelle : tokens `src/styles.css`, fonts (Instrument Serif + Inter), composants shadcn customisés (Button warm, Card, Table).
2. Enable Lovable Cloud.
3. Migration schéma complet (≈35 tables ci-dessous) avec RLS et GRANTs.
4. Auth (email/password + magic link pour clients) + page `/auth`.
5. Layout back-office : sidebar par espaces (Dashboard, CRM, Projets, Tâches, Contenu, Portail, Finance, Ressources, Réunions, Réglages).
6. Layout public : header/footer, home placeholder.

## Phase 1 — Modules opérationnels (turn 2-3)

- **Dashboard** : cartes KPI (CA signé/facturé/encaissé, projets, tâches en retard, pipeline, activité récente).
- **CRM** : clients, entreprises, contacts, opportunités avec pipeline kanban, timeline unifiée par client, recherche globale.
- **Projets** : liste + kanban + calendrier, détail projet avec phases, checklist, timeline, liens vers tâches/fichiers/factures.
- **Tâches** : vues liste/kanban/calendrier/aujourd'hui/en retard, sous-tâches, récurrence basique, assignation.

## Phase 2 — Client & contenu (turn 3-4)

- **Portail client** `/portal/[id]` : accès magic link, projets autorisés, commentaires sur livrables, validation/refus/demande de modif, messagerie fil de discussion, transformation commentaire → tâche.
- **Portfolio public** `/portfolio` + `/portfolio/[slug]` : projets publiés depuis le back-office.
- **Site vitrine** : home, à propos, services, contact (avec form + email Resend), mentions.
- **CMS léger** : édition des blocs home/about/services, gestion témoignages, services, CTA.

## Phase 3 — Finance, contenu social, ressources (turn 4-5)

- **Facturation** : devis (édition + PDF), factures (statuts brouillon/envoyé/vu/payé/retard), acomptes, dépenses, factures fournisseurs, vue trésorerie simple, marge par projet, export Indy CSV.
- **Calendrier éditorial** : posts sociaux avec statuts (idée→publié), vues mois/semaine/liste, drag-drop, filtres réseau/client, bibliothèque de contenus.
- **Ressources** : dossiers hiérarchiques, upload fichiers Cloud Storage, partage par client/projet, tags confidentialité.
- **Réunions** : notes structurées (résumé, décisions, actions, blocages), génération auto de tâches depuis les actions, envoi CR au client.
- **Assets** : bibliothèque avec versions, prévisualisation, liaison client/projet.

## Phase 4 — Workflows & permissions (turn 5-6)

- **Validation** : circuits d'approbation sur devis, contrats, visuels, publications.
- **Versions** : historique fichier par fichier, marquage dernière version validée.
- **Signature électronique interne** : envoi, ordre signataires, rappels email, audit trail, PDF final archivé (pas de certification eIDAS en V1).
- **Automatisations** : moteur simple à règles (`trigger → action`) — statut projet, création tâches depuis template, relances impayés, proposition publication.
- **Emails** : templates Resend (contact, devis, relance, validation, livraison, facture, CR réunion), timeline email par client.
- **Permissions** : matrice rôle × ressource, journal d'activité `activity_logs`, garde `has_role` sur toutes les policies sensibles.

## Schéma de données (résumé)

`users, user_roles, clients, companies, contacts, opportunities, projects, project_phases, project_reviews, tasks, task_comments, meetings, meeting_notes, messages, emails, email_templates, quotes, invoices, invoice_items, vendor_invoices, payments, expenses, documents, assets, asset_versions, content_blocks, portfolio_projects, testimonials, services, social_posts, calendar_events, tags, categories, notifications, activity_logs, client_portal_access, approvals, approval_steps, signatures, signature_signers, time_entries, templates, automations, automation_runs`

Toutes les tables `public.*` ont RLS activé, GRANTs explicites `authenticated`/`service_role`, policies scopées à `auth.uid()` via `has_role`.

## Ce que j'exclus explicitement de la V1

- Visio native (utilise Google Meet/Zoom, un champ `meeting_url` suffit).
- Chat temps réel (fil de discussion asynchrone avec Realtime en V2).
- OCR / import auto des factures fournisseurs.
- Comparaison visuelle diff sur PDF/images (juste liste des versions).
- Sync bidirectionnelle Indy (export CSV manuel).
- Signature légalement certifiée (audit trail interne uniquement).
- Time tracking chrono (juste saisie manuelle `time_entries`).
- Moteur d'automatisation graphique type Zapier (règles JSON éditables côté admin).

## Structure de routes

```
/(public)  home, about, services, portfolio, portfolio/$slug, contact, legal
/auth      login (email/pwd + magic link)
/portal/$clientId  espace client (magic link)
/_authenticated
  /dashboard
  /crm  /crm/clients/$id  /crm/opportunities
  /projects  /projects/$id
  /tasks
  /content  (calendrier éditorial + CMS)
  /finance  /finance/invoices  /finance/expenses
  /resources
  /meetings  /meetings/$id
  /settings  (rôles, templates, automations, permissions)
```

## Livrable immédiat après validation

Turn suivant, je fais tout Phase 0 + démarre Phase 1 (Dashboard + CRM). Puis on itère par phase, avec captures à chaque étape.

Dis-moi si tu valides ce périmètre "V1 large mais scaffoldée" ou si tu préfères une V1 plus resserrée mais plus profonde.
