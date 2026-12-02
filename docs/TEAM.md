# Équipe Earth Mechanics Academy

Cette équipe améliore l'Earth Mechanics Academy à partir de la revue exhaustive (187 besoins). Chaque membre est un agent IA. Chaque développeur possède des fichiers en exclusivité : personne ne modifie le fichier d'un autre. Le contrat qui relie les fichiers est dans [SPEC.md](SPEC.md).

## Organigramme

```mermaid
flowchart TD
    CR["Camille Rousseau<br/>Head of Product"]
    NB["Nathan Belkacem<br/>Tech Lead, architecte"]
    HD["Hélène Dubois<br/>Engineering Manager"]

    CR --> NB
    CR --> HD

    subgraph SQ_MOT["Squad Moteur d'apprentissage"]
        IC["Inès Carvalho<br/>Développeuse front-end senior"]
    end

    subgraph SQ_INT["Squad Interface"]
        TN["Théo Nguyen<br/>Designer UX, développeur accessibilité"]
    end

    subgraph SQ_CON["Squad Contenu"]
        AO["Dr. Amara Okonkwo<br/>Sismologie et océan"]
        LB["Dr. Lukas Brenner<br/>Déformation"]
        SM["Dr. Sofía Mendieta<br/>Volcanologie"]
        KW["Dr. Kenji Watanabe<br/>Géodynamique"]
        ES["Dr. Elif Şahin<br/>Milieux continus et glace"]
        MF["Dr. Marcus Feld<br/>Synthèse et oral"]
    end

    subgraph SQ_QUA["Squad Qualité"]
        YH["Yasmine Haddad<br/>Ingénieure qualité et outillage"]
    end

    subgraph REVUE["Revue"]
        PL["Dr. Paul Lemaire<br/>Relecteur scientifique"]
        CM["Chloé Martin<br/>Relectrice code et UX"]
    end

    subgraph INTEG["Intégration"]
        AP["Ana Petrović<br/>Ingénieure release et intégration"]
    end

    NB --> SQ_MOT
    NB --> SQ_INT
    NB --> SQ_QUA
    HD --> SQ_CON
    HD --> REVUE
    HD --> INTEG

    SQ_CON -. "contenus" .-> PL
    SQ_MOT -. "code" .-> CM
    SQ_INT -. "markup, CSS" .-> CM
    SQ_QUA -. "validateur" .-> CM
    PL --> AP
    CM --> AP
```

Lecture du schéma :
- Camille fixe le périmètre et les priorités. Nathan tient le contrat de schéma. Hélène planifie et débloque.
- Les squads Moteur, Interface et Qualité dépendent techniquement de Nathan. La squad Contenu, la revue et l'intégration dépendent d'Hélène.
- Tout le code passe par Chloé. Tout le contenu scientifique passe par Paul. Ana intègre, lance le validateur et pousse sur `main`.

## Rôles, responsabilités et fichiers

| Squad | Rôle | Personne | Responsabilités | Fichiers (propriété exclusive) |
|---|---|---|---|---|
| Direction | Head of Product | Camille Rousseau | Objectifs mesurables, périmètre, arbitrages, rejet motivé des besoins hors périmètre | `docs/SPEC.md` (co-auteure) |
| Direction | Tech Lead, architecte | Nathan Belkacem | Contrat de schéma (contenu, progression, export), préfixes d'ids, revue d'architecture | `docs/SPEC.md`, `docs/TEAM.md` |
| Direction | Engineering Manager | Hélène Dubois | Planning, attribution des besoins, suivi de la traçabilité, déblocage entre squads | aucun fichier de code |
| Moteur d'apprentissage | Développeuse front-end senior | Inès Carvalho | Saisie numérique robuste, facteur d'échelle, tolérances par compétence, mélange des QCM, explications des distracteurs, maîtrise au premier essai, Leitner, export, import, réinitialisation, validation et migration du stockage, aria-live, titre et focus par route, feedback diagnostique, drill (filtres, notes, minuteur, mode examen, Hertz), grilles d'oral, widgets, complétion des leçons, fiche de formules, tableau de bord | `app.js` |
| Interface | Designer UX, développeur accessibilité | Théo Nguyen | Retrait des majuscules sur les symboles, lien d'évitement, région live, styles des nouveaux éléments du moteur, contraste des bordures, cibles tactiles, focus, taille de police des champs, compteur mobile, chargement des scripts, SRI, favicon | `index.html` |
| Contenu | Ingénieure contenu sismologie et océan | Dr. Amara Okonkwo | Clé s4, w10, w12, marées Ω−ω, nouvelles leçons (statistique de la sismicité, spectres de source, sismologie d'exploration), beachballs, Kajiura, indices, Concept, `why`, `calc` | `content/seismology.js`, `content/waves.js` |
| Contenu | Ingénieur contenu déformation | Dr. Lukas Brenner | Facteur 2 de V/(πD), conventions de signe, k2, d23, d17 (`scale`), Byerlee, gravimétrie, Okada, LOS, notation, indices, Concept, `why`, `calc` | `content/crust.js`, `content/deformation.js` |
| Contenu | Ingénieure contenu volcanologie | Dr. Sofía Mendieta | Leçon eruption (GR²/8μ, évent bloqué), fragmentation, HW4, HW8, β_f, columns, mistakes, indices, Concept, `why`, `calc` | `content/volcanology.js` |
| Contenu | Ingénieur contenu géodynamique | Dr. Kenji Watanabe | f9, 90 mW/m², 56 contre 130 km, t11, t12, leçon numbers, glossaire des notations, géomagnétisme, HW7 P1, géochimie, indices, Concept, `why`, `calc` | `content/thermal.js`, `content/foundations.js` |
| Contenu | Ingénieure contenu milieux continus et glace | Dr. Elif Şahin | « Déviatorique », conventions de signe, c5, c8, c15, i8, i9, i10, navier, massbal, glacierwaves, indices, Concept, `why`, `calc` | `content/continuum.js`, `content/ice.js` |
| Contenu | Ingénieur contenu synthèse et oral | Dr. Marcus Feld | Catégorie Hertz, grilles `rubric` du drill, d6, d11, d12, d13, d20, d26, FFM, leçon sur l'inversion, problèmes en chaîne, références des encadrés « In research » | `content/synthesis.js`, `content/drill.js` |
| Qualité | Ingénieure qualité et outillage | Yasmine Haddad | Validateur de contenu (schéma, ids, références, `calc`), test de fumée Playwright, étape de validation dans la CI, README | `scripts/check-content.js`, `scripts/smoke-test.js`, `.github/workflows/pages.yml`, `README.md`, `package.json` |
| Revue | Relecteur scientifique | Dr. Paul Lemaire | Relit chaque clé, chaque `calc` et chaque nouvelle leçon. Recalcule en Python les valeurs douteuses | lecture seule |
| Revue | Relectrice code et UX | Chloé Martin | Relit `app.js`, `index.html` et les scripts. Vérifie le contrat, l'accessibilité et le mode sombre | lecture seule |
| Intégration | Ingénieure release et intégration | Ana Petrović | Fusionne le travail, lance `node scripts/check-content.js` et le test de fumée, corrige les conflits d'interface, commit et push sur `main` | aucun fichier en propre, arbitrage final |

## Règles de travail

1. Un fichier, un propriétaire. Pour changer le fichier d'une autre squad, on ouvre une demande à son propriétaire.
2. Le contrat de schéma de [SPEC.md](SPEC.md) fait foi. En cas de doute, Nathan tranche et met la spec à jour.
3. Chaque calcul est vérifié en Python ou en Node avant d'être écrit. Chaque réponse numérique porte un champ `calc`.
4. Le site reste en anglais. Les documents d'équipe restent en français.
5. Aucun développeur ne fait de commit ni de push. Seule Ana intègre et pousse.
