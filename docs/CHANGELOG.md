# Journal des modifications — Earth Mechanics Academy v2

Itération « revue exhaustive » : 187 besoins, 9 squads, intégration par Ana Petrović (release et intégration).
Date d'intégration : 2 décembre 2026. Le site reste en anglais. Les documents d'équipe (docs/) sont en français.

## En chiffres

| | Avant (HEAD) | Après |
|---|---|---|
| Modules | 10 | 10 |
| Leçons | 69 | 77 |
| Exercices | 147 | 295 (93 QCM, 184 numériques, 18 oraux) |
| Exercices avec indices | 16 | 210 sur 210 de niveau 2–3, plus des niveaux 1 |
| Questions de drill | 40 | 69, toutes avec une grille |
| `calc` vérifiés | 0 | 184 sur 184 numériques, écart ≤ 0,5 % |
| Part « Concept » (niveau 1) | — | 22,7 %, au moins 4 par module |
| app.js | 569 lignes | environ 1300 lignes |

## Changements par squad

### Engine (Inès Carvalho, app.js)
- Saisie des réponses (§ 3.3) : `parseNum` exposé dans `window.EMA`, puissance de dix (`scale`), tolérance par compétence, diagnostic de l'erreur (×1000, ×2, ×π, signe…), valeur de référence après 2 essais, bouton « I think the reference answer is wrong ».
- QCM : choix mélangés à chaque affichage, navigation au clavier, explication du distracteur choisi (`why`).
- Maîtrise et révision espacée : progression v2, crédit au premier essai seulement, « maîtrisé » = juste deux jours différents, boîtes de Leitner (1, 3, 8, 20, 50 jours), page #practice-due.
- Sauvegarde : page #progress avec export, import, réinitialisation, copie de secours ; données illisibles mises de côté avec un bandeau.
- Drill : filtres, notes conservées, minuteur, examen blanc de 5 questions, grilles d'auto-évaluation, catégorie Hertz.
- Accessibilité : titre et focus à chaque route, région #live, menu mobile avec Échap et `inert`, curseurs étiquetés.
- Widgets : tsunami, marées (Ω_M), isostasie, magnitude, Mogi, refroidissement, carte des notions.
- Pages : #formulas (fiche imprimable avec recherche), tableau de bord, page introuvable.

### Interface (Théo Nguyen, index.html)
- Majuscules retirées des en-têtes qui portent des symboles et des unités.
- Lien d'évitement, région #live, scripts en `defer`, squelette de chargement.
- Contrastes (`--line-strong`), cibles tactiles d'au moins 24 px, champs à 16 px (pas de zoom iOS).
- SRI sur KaTeX, favicon, description, compteur mobile, styles de toutes les classes du moteur, styles d'impression.

### Sismologie (seis : seismology.js, waves.js)
- Nouvelles leçons `seis-stats`, `seis-spectra`, `seis-explore`. Figure de trois beachballs et exercices de lecture.
- Corrections : clé de s4 (7,04), Ω_M dans toute la leçon tides, w8 (20,5 km), Chili 2010 (22–23 h), flux d'énergie ½ρgA²c, domaine de validité des ondes de flexion-gravité.
- seismology : 12 → 40 exercices ; waves : 14 → 20 exercices.

### Croûte et déformation (crust : crust.js, deformation.js)
- Facteur 2 entre γ̇ et ε̇₁₃, signes de Terzaghi, drainage par les deux faces, loi de Byerlee à deux branches, anomalies de gravité.
- Nouvelle leçon `defm-insar` (ligne de visée, traces montante et descendante, tenseur de déformation par GNSS).
- Signe de la formule de Mohr corrigé (erreur absente de la revue).
- crust : 28 exercices ; deformation : 48 exercices.

### Volcanologie (volc : volcanology.js)
- Vitesse d'ascension GR²/(8μ), test d'étranglement de l'évent, bilan de quantité de mouvement complet (HW8), nouvelle leçon `volc-frag` sur la fragmentation, β_f du magma bulleux, colonnes pliniennes.
- 16 → 35 exercices.

### Thermique et fondations (thermal : thermal.js, foundations.js)
- Nouvelles leçons `found-notation` (glossaire des symboles) et `found-geomag` (géomagnétisme et paléomagnétisme).
- Exercices de rappel sur les ordres de grandeur, épaisseurs de lithosphère, profondeur de peau sous ses deux formes, poussée à la dorsale (3,8×10¹² N/m), section « What Kelvin didn't know ».
- foundations : 28 exercices ; thermal : 13 → 29 exercices.

### Milieux continus et glace (cont : continuum.js, ice.js)
- Notation unifiée (η viscosité, μ = G module de cisaillement, f frottement, k perméabilité).
- Déviateur distinct de l'écart au lithostatique, conventions de signe, leçon navier avec exemple et exercices, γ de la calotte défini, bilan de masse et ondes cinématiques.
- continuum : 23 exercices ; ice : 19 exercices.

### Synthèse et drill (synth : synthesis.js, drill.js)
- Nouvelle leçon `synth-inverse` (moindres carrés, régularisation, courbe en L, résolution).
- Problèmes en chaîne y13 à y17, méthode de prévision des ruptures (Voight 1988), arbres d'événements.
- Drill : grilles sur les 68 questions, 14 questions Hertz, 14 questions de sismologie et de déformation, d12, d13, d20 et d27 corrigées.

### Qualité (tools : scripts/check-content.js, scripts/smoke-test.js, CI)
- Validateur de contenu (ids, références, `calc` contre `ans`, schéma, délimiteurs mathématiques) avec auto-test.
- Test de fumée Playwright : toutes les routes, en clair et en sombre, à 1280 et 390 px, plus des tests ciblés.
- CI : job de contrôle bloquant avant le déploiement, actions épinglées par SHA, package.json, README.

### Release et intégration (Ana Petrović)

Corrections des constats de la revue d'intégration :

**app.js**
- **Drill (majeur)** : une note ne s'empile plus. Le premier clic sur une carte fige l'état de départ ; un nouveau clic recalcule depuis cet état. 5 × « Nailed it » donne la boîte 1 et non la boîte 5.
- **Menu mobile (majeur)** : quand la fenêtre dépasse 920 px, le menu se ferme et `#view` n'est plus `inert` (écoute de `matchMedia`).
- **Maths en bloc (majeur)** : `\[…\]` est toujours enveloppé dans `.katex-display`, qui défile horizontalement au besoin.
- **Virgule ambiguë (majeur)** : « 5,540 » est refusé sans compter d'essai, avec le message « Ambiguous comma: write 5540 or 5.540. ». « 264,6 » et « -0,45 » restent des virgules décimales. SPEC § 3.3 et le tableau du test de fumée sont à jour.
- **« Review these lessons next » (majeur)** : un nouveau champ `miss` enregistre l'issue du dernier premier essai. Une réussite au premier essai n'apparaît plus comme « a recent miss ».
- **Unités (mineur)** : une unité qui commence par un chiffre (« 1/yr ») n'est retirée que si un espace la précède. « 0.1/yr », « 2.1/yr » et « 0.38/yr » sont lus correctement. « µ » (U+00B5) vaut « μ ».
- **Carte d'exercice (mineur)** : après une bonne réponse, Check et les choix sont désactivés ; les clics suivants ne comptent plus. Un deuxième succès le même jour affiche « Already counted today ».
- **Classes sans style (mineur)** : `dueBadge` émet `overdue`, `due` ou `later` ; styles ajoutés pour `.sq.mastered` (anneau et ✓), `.retrieval`, `.search-results` et `.no-print` à l'impression.
- **Récupération v1 (mineur)** : si la v2 est illisible et qu'une v1 valide existe, le bandeau propose « Recover from the previous version (v1) ».
- **Compteur de l'en-tête (mineur)** : il ne compte que les QCM et les numériques (277), comme #progress.
- **Notes de drill (mineur)** : une note effacée supprime l'entrée vide, donc export puis import donne un état identique.
- Symboles en HTML dans les widgets : Δσ<sub>tect</sub>, aΩ<sub>M</sub>, w₀e<sup>−π</sup> (besoin 56).

**index.html**
- `.les-list .m` passe à la ligne (et sous le résumé à moins de 520 px) : plus de débordement sur les pages de module.
- Contour de focus visible sur « Import progress » (`.imp-l:has(+ input:focus-visible)`).
- `meta viewport` dans index.html : le fichier fonctionne aussi servi tel quel. build-pages.sh et le test de fumée ne l'ajoutent que s'il manque.

**Contenu**
- v18 : `why[0]` écrit en `R`…``. Le validateur rejette désormais tout caractère de contrôle (`\r \t \b \f \v`), avec un auto-test.
- d23 : vitesse de forçage aΩ_M ≈ 448 m/s, r² = 0,68, A ≈ 3,15 A_eq ≈ 0,84 m, résonance vers 20,5 km.
- y13 : l'énoncé parle de la crête principale partie du point de soulèvement maximal (28,5 min).
- defm-insar : composante nord ≈ −0,17 sin θ, soit environ −0,1 pour θ ≈ 35–40°.
- Indices qui donnaient la réponse : c18 (ρg et k), t8 (ρgλ), t17 (Δρgb), t16 (2,20×10¹² N/m avant le crochet ; le crochet vaut 1,033, et non 1,12 comme l'indiquait la revue).
- c17 : −39,5 MPa et +39,5 MPa.
- f7 : 10⁻²¹ (3,1×10⁻²¹).
- h11 : « raindrop 2 mm across (radius 1 mm) » et « crystal of radius 1 mm ».
- c12 : alimentation constante précisée. v19 porte maintenant sur l'épaississement quand la longueur double (2^¼ ≈ 1,19).
- w12 : Ω_M = 7,03×10⁻⁵ s⁻¹, réponse 495 km ; la solution cite 478 km pour la fréquence solaire.
- f5 et f6 : 1 an = 3,156×10⁷ s (453 ans, 17,8 km).
- lithcool : le long calcul de poussée à la dorsale passe en maths de bloc (débordement à 390 px).

**Besoins repris d'autres squads**
- 68 : question de drill x15 « How do we know that the seafloor spreads? » (bandes de 50 km pour 1 Myr, soit 5 cm/an).
- 105 : d19 cite le contre-exemple du basalte plinien (Etna 122 av. J.-C., Tarawera 1886), dans la réponse et la grille.
- 186 : section « Water and CO₂ » dans la leçon eos (solubilité du CO₂ ≈ 5 ppm/MPa dans un basalte, inclusions vitreuses : 1000 ppm de CO₂ ≈ 200 MPa ≈ 7 km).
- 132 : exercice w20 sur la longueur d'onde de transition flexion-gravité (h = 200 m : 5,84 km ; l'exemple garde h = 300 m : 8 km).
- 176 : `node_modules/` dans .gitignore et `.github/dependabot.yml` pour les actions épinglées.

Tous les calculs ont été refaits en Python avant d'être écrits.

## Bilan des 187 besoins

| Squad | Besoins attribués | Traités | Partiels |
|---|---|---|---|
| engine | 50 | 50 | 74 |
| ui | 9 | 9 | — |
| seis | 24 | 24 | 2 |
| crust | 25 | 25 | — |
| volc | 14 | 14 | — |
| thermal | 21 | 21 | 24 |
| cont | 22 | 22 | 37 |
| synth | 18 | 18 | 75 |
| tools | 2 | 2 | 176 |
| Rejetés par la spec | 2 | — | — |
| **Total** | **187** | **185** | **6 partiels** |

**185 besoins sont traités.** 179 le sont entièrement et 6 en partie. Les 5 besoins que le squad cont signalait comme partiels (37, 38, 50, 132, 153) sont complétés : les autres squads ont livré leur part, et l'intégration a ajouté w20 pour le 132. Les 3 besoins partiels de thermal (68, 24, 186) : 68 et 186 sont complétés à l'intégration ; 24 reste partiel.

**Non traités (2)**
- 72 : un type d'exercice « code » avec notebooks Python exige un environnement d'exécution que le site statique n'offre pas. Hors périmètre de cette itération.
- 138 : les résumés des cours 1a à 5 ne sont pas disponibles. On ne peut pas recouper les numéros d'équation sans la source.

**Traités en partie (6)**
- 2 : la figure statique des beachballs et trois exercices sont en place. Le widget interactif strike/dip/rake reste à faire.
- 24 : sept exercices de rappel et deux de mise à l'échelle sont en place. Le mode « flashcards » sur le tableau des ordres de grandeur demande un nouveau mode du moteur.
- 37 : la notation est unifiée et le glossaire `found-notation` existe. Le rappel du sens d'un symbole au survol n'est pas fait.
- 74 : export, import et réinitialisation sont faits. L'usage hors ligne (PWA, KaTeX local) est hors périmètre (SPEC § 2).
- 75 : 14 questions Hertz avec deux relances numérotées. De vraies relances enchaînées demanderaient un changement de schéma et du moteur.
- 176 : CI, validateur, test de fumée, .gitignore et dependabot sont faits. Le fichier LICENSE n'est pas ajouté : le choix de licence revient aux responsables du projet.

## Résultats des tests

Lancés le 2 décembre 2026, après toutes les corrections.

| Test | Résultat |
|---|---|
| `node --check` sur app.js, content/*.js, scripts/*.js | 14 fichiers sur 14 |
| `node scripts/check-content.js --self-test` | 19 contrôles sur 19 (dont le nouveau contrôle des caractères de contrôle) |
| `node scripts/check-content.js` | 0 erreur, 1 avertissement voulu (i10 renvoie à la leçon isostasy du module crust, besoin 131) |
| `scripts/smoke-test.js`, serveur intégré (index.html enveloppé comme par build-pages.sh) | 75 sur 75, 4 balayages de 104 routes |
| `scripts/smoke-test.js --base` contre `python3 -m http.server 8952` (index.html servi tel quel, sans doctype, mode quirks) | 75 sur 75 |
| `./scripts/build-pages.sh` puis `smoke-test.js --root _site --quick` | 48 sur 48 |

Le test de fumée a gagné 8 contrôles de non-régression pour les constats de cette revue : notes de drill non empilées, carte désactivée après succès, « recent miss », compteur sans oraux, `.katex-display`, absence d'erreur console, récupération v1 et `inert` après redimensionnement. Le tableau de saisie § 3.3 passe de 12 à 19 lignes (virgule ambiguë, unités « 1/yr » et « µ »). Une nouvelle option `--base URL` lance le test contre un serveur externe.

**Migration de la progression.** Une progression v1 (`ema-progress-v1`) avec exercices résolus et tentés, leçons terminées, notes de drill « n », « s », « m » et dernière leçon passe en v2 sans perte. La clé v1 reste intacte. Le compteur de l'en-tête affiche bien « 1 / 277 ». Si la v2 est illisible, le bouton « Recover from the previous version (v1) » restaure les mêmes données.

**Sans doctype.** Servi tel quel par `python3 -m http.server` (sans doctype, donc en mode quirks), le site passe les 75 contrôles : aucune erreur console, aucun débordement à 390 px, menu mobile fonctionnel.

**Débordement à 390 px.** Aucun débordement horizontal sur les 104 routes, en clair et en sombre, y compris #mod-found, #mod-volc, #mod-seis, #mod-synth, #mod-defm, #les-glaciers, #les-measure, #les-synth-inverse, #les-friction et #les-lithcool.

Le dossier `_site` a été supprimé après les tests. Aucun commit n'a été fait.
