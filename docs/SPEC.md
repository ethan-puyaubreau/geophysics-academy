# Spécification : Earth Mechanics Academy, version 2

Auteurs : Camille Rousseau (Head of Product), Nathan Belkacem (Tech Lead).
Source : revue exhaustive (note 6,5/10, 187 besoins, index 0 à 186). Organisation : [TEAM.md](TEAM.md).

Cette spec dit ce que l'on construit, comment on le mesure et quel schéma tout le monde suit. Le contrat de schéma (section 3) est normatif : le moteur, les contenus et le validateur l'appliquent à la lettre. Les mots DOIT, NE DOIT PAS et PEUT ont leur sens normatif.

Le site reste en anglais. Tout texte visible par l'étudiant est en anglais.

## 1. Objectifs mesurables

La revue fixe trois priorités : une correction digne de confiance, une maîtrise probante, une progression sûre et un contenu complet. Chaque objectif ci-dessous se vérifie par `node scripts/check-content.js` (V) ou par `node scripts/smoke-test.js` (S).

| # | Objectif | Avant | Cible | Vérification |
|---|---|---|---|---|
| O1 | Clés numériques fausses ou mal arrondies | 4 (s4, f9, w12, c5) et d20 dans le drill | 0 | V : tout exercice `num` porte `calc`, et `calc` correspond à `ans` à 0,5 % près |
| O2 | Exercices `num` qui portent un champ `calc` | 0 % | 100 % | V |
| O3 | Saisies justes refusées | au moins 6 cas (virgule, −, ×10ⁿ, unités ×10⁶, %) | 0 sur la table de saisie du § 3.3 | S |
| O4 | Exercices de niveau 2 ou 3 avec au moins 2 indices | 11 % (16 sur 147) | au moins 90 % | V |
| O5 | QCM avec un champ `why` complet | 0 % | 100 % | V |
| O6 | Part de la position la plus fréquente de la bonne réponse dans les QCM | 79 % (B : 30 sur 38) | au plus 40 % dans le fichier source, et ordre mélangé à l'affichage | V et S |
| O7 | Exercices de niveau 1 (Concept) | 15 % (22 sur 147), 0 en synth, 1 en thermal | au moins 20 % au total, au moins 3 par module | V |
| O8 | Leçons sans exercice | 7 | 0 | V |
| O9 | Leçons sans exemple résolu | 13 | 0 (la leçon `map` est exemptée) | V |
| O10 | Maîtrise sans récupération | « Mastered » en 4 clics par QCM | une réussite ne compte qu'au premier essai, la maîtrise exige 2 réussites à des jours différents | S |
| O11 | Révision espacée | absente | Leitner sur exercices et drill, file « Due today » | S |
| O12 | Perte de progression | stockage corrompu = page blanche, aucun export | aucune page blanche sur 5 stockages corrompus ; export puis import restitue un état identique | S |
| O13 | Accessibilité | 27 tabulations avant le contenu, pas d'aria-live, titre figé | lien d'évitement en 1 tabulation, retours annoncés, titre et focus par route, cibles d'au moins 24 px | S |
| O14 | Drill | aucune catégorie Hertz, notes du drill inutilisées | catégorie Hertz de 12 à 15 questions, filtres « Due », « Missed + Shaky », « Never seen », grille `rubric` sur 100 % des items | V et S |
| O15 | Couverture | pas de sismicité statistique, de spectres de source, d'inversion ni de fragmentation | une leçon pour chacun, avec au moins 3 exercices | V |
| O16 | Déploiement | CI limitée à `node --check` | le validateur bloque le déploiement en cas d'erreur | CI |
| O17 | Erreurs console | 0 | 0 sur toutes les routes, en clair et en sombre, à 390 px et à 1280 px | S |

## 2. Périmètre

### Dans le périmètre
- Toutes les corrections de contenu de la revue (clés, énoncés, conventions, notations, chiffres incohérents).
- Le moteur : saisie, tolérances, mélange des QCM, indices gradués, feedback diagnostique, maîtrise au premier essai, Leitner, drill, grilles d'oral, export, import, réinitialisation, migration du stockage, accessibilité, widgets, page de progression, fiche de formules, route introuvable.
- L'interface : CSS et markup des nouveaux éléments, lien d'évitement, contraste, cibles tactiles, chargement des scripts.
- Les nouvelles leçons : statistique de la sismicité, spectres de source et énergie, sismologie d'exploration, fragmentation, inversion, glossaire des notations, géomagnétisme.
- L'outillage : validateur de contenu, test de fumée, CI bloquante, README.

### Hors périmètre (cette itération)
- Réécrire le site dans un framework. Le site reste statique, sans étape de build autre que `scripts/build-pages.sh`.
- Le type d'exercice « code » et les notebooks Python (besoin 72, rejeté).
- La vérification contre les résumés des cours 1a à 5, absents (besoin 138, rejeté).
- Le mode hors ligne complet (service worker, KaTeX embarqué). L'export couvre le risque de perte. Le besoin 74 est traité pour sa partie export et import.
- La synchronisation entre appareils par un serveur. L'export et l'import JSON en tiennent lieu.
- Le découpage des longues leçons de `deformation.js` en nouvelles leçons. On garde les ids existants. On insère des questions de récupération en cours de leçon avec le champ `after` (§ 3.1).

### Règles qui s'imposent à tous
- On NE DOIT PAS renommer ni supprimer un id existant de module, de leçon, d'exercice ou de drill. La progression des étudiants est indexée sur ces ids.
- On NE DOIT PAS ajouter de librairie, sauf depuis cdnjs avec une version exacte. Playwright est un outil de développement : il est déclaré dans `package.json` et ne part jamais sur le site.
- Chaque nombre écrit dans le contenu est vérifié en Python ou en Node avant d'être écrit.
- Les fichiers de contenu gardent leur forme : une IIFE, `const R = String.raw`, `COURSE.modules.push({...})` ou `COURSE.drill = (COURSE.drill || []).concat([...])`. On n'ajoute aucune balise `<script>` : les nouvelles leçons vont dans les fichiers existants.

## 3. Contrat de schéma

### 3.1 Exercice (`module.problems[]`)

Champs existants, inchangés : `id`, `lvl` (1, 2 ou 3), `skill`, `type` (`"mc"`, `"num"` ou `"oral"`), `lesson`, `q`, `choices`, `ans`, `tol`, `unit`, `unitText`, `hints`, `sol`, `src`.

Nouveaux champs :

| Champ | Type | Obligatoire | Règle |
|---|---|---|---|
| `hints` | tableau de 1 à 3 chaînes | oui pour `lvl` 2 ou 3 de type `num` ou `mc` (au moins 2) ; facultatif sinon | Indices gradués, dans cet ordre : 1. le principe physique (quel bilan, quelle loi) ; 2. l'équation, avec ses symboles ; 3. une valeur intermédiaire chiffrée. Un indice NE DOIT PAS donner la réponse finale. Chaque indice est une chaîne `R\`...\``, sans préfixe « Hint 1 » : le moteur ajoute l'étiquette. |
| `why` | tableau de chaînes, même longueur que `choices` | oui pour tout `mc` | `why[i]` explique pourquoi le choix `i` est faux, en une ou deux phrases. `why[ans]` PEUT être `""` ; s'il est rempli, il dit pourquoi la bonne réponse est juste. Les indices de `why` suivent l'ordre de `choices` dans le fichier, jamais l'ordre affiché. |
| `calc` | chaîne | oui pour tout `num` | Expression JavaScript pure qui recalcule `ans`, dans la même unité et à la même échelle que `ans`. Voir § 3.4. |
| `scale` | entier | non | Puissance de dix portée par l'unité affichée. `unit:"×10⁶ m³"` donne `scale:6`. `unit:"%"` donne `scale:-2`. `unit:"×10⁻⁸"` donne `scale:-8`. Voir § 3.5. |
| `rubric` | tableau de 3 à 5 chaînes | oui pour tout `oral` | Critères à cocher, tirés de la réponse modèle : bilan nommé, équation, nombre avec unité, hypothèse, observation. Chaque critère est vérifiable, par exemple « Gives \(c\tau/\lambda\approx0.2\) for Tohoku ». |
| `after` | entier | non | Index de section (0 = première section) après lequel le moteur insère cet exercice dans la leçon, comme question de récupération. Seuls les exercices de niveau 1 ou 2 PEUVENT porter `after`. |

Règles complémentaires :
- `ans` d'un `num` est la valeur de `calc` arrondie à au moins 3 chiffres significatifs.
- `ans` d'un `mc` reste l'index dans `choices` tel qu'écrit dans le fichier. Le moteur mélange à l'affichage et remappe. Dans chaque fichier, aucune position (0, 1, 2, 3) NE DOIT porter plus de 40 % des bonnes réponses.
- Un distracteur NE DOIT PAS être juste sous une lecture rigoureuse (cas c8 et s9 de la revue).
- `lesson` DOIT désigner une leçon existante, de préférence du même module.

### 3.2 Tolérance par défaut selon la compétence

Quand `tol` est absent, le moteur et le validateur appliquent :

| `skill` | Tolérance par défaut |
|---|---|
| `Estimate`, `Scaling` | 0,15 (15 %) |
| toute autre compétence | 0,05 (5 %) |

Règles :
- Un `tol` explicite l'emporte toujours.
- Un exercice `Estimate` ou `Scaling` NE DOIT PAS porter `tol` < 0,10. Le validateur le signale en avertissement.
- Pour `Estimate` et `Scaling`, une réponse hors tolérance mais à moins d'un facteur 2 de `ans` reçoit le retour « Right order of magnitude. Refine your numbers. » (classe `.fb.near`). Elle compte comme une réponse fausse.

### 3.3 Lecture d'une saisie numérique (moteur)

La fonction `parseNum(str, p)` DOIT renvoyer un nombre ou `null`, dans cet ordre :
1. Retirer les espaces, y compris l'espace insécable (U+00A0) et l'espace fine (U+202F).
2. Retirer une unité finale égale à `stripTex(p.unit)` ou à `p.unitText` (« µ » U+00B5 est lu comme « μ » ; pour une unité `1/x`, `/x` est aussi accepté). Une unité qui commence par un chiffre n'est retirée que si un espace la précède, et seulement si le reste finit par un chiffre ou un point.
3. Remplacer le moins Unicode « − » (U+2212) par « - ».
4. Convertir les exposants Unicode (⁰ à ⁹, ⁻, ⁺) en chiffres ASCII.
5. Accepter comme multiplicateur de puissance de dix : `×`, `x`, `X`, `·`, `*`, suivis de `10^n`, `10**n` ou `10` puis un exposant Unicode. Convertir en `e`.
6. Virgule : une seule virgule et aucun point signifie une virgule décimale (« 264,6 » vaut 264.6), sauf la forme ambiguë `^[+-]?\d{1,3},\d{3}$` (« 5,540 ») : elle renvoie `null` avec le message « Ambiguous comma: write 5540 or 5.540. », et aucune tentative n'est comptée. Une virgule de milliers n'est acceptée que sous la forme `\d{1,3}(,\d{3})+(\.\d+)?`. Tout autre usage renvoie `null` avec le message « Use a decimal point, e.g. 264.6 ».
7. `Number()` sur le reste. Si le résultat n'est pas fini, renvoyer `null`.

Table de saisie (le test de fumée l'exécute sur la fonction exposée `window.EMA.parseNum`) :

| Saisie | Valeur attendue |
|---|---|
| `264,6` | 264.6 |
| `-0,45` | −0.45 |
| `−0.45` | −0.45 |
| `2.646×10²` | 264.6 |
| `2.646 x 10^2` | 264.6 |
| `5.6e-8` | 5.6e-8 |
| `5.6·10⁻⁸` | 5.6e-8 |
| `1.81e7 m³` (unit `×10⁶ m³`) | 1.81e7, accepté grâce à `scale` |
| `1,234.5` | 1234.5 |
| `1,2,3` | `null` |
| `5,540` | `null` (virgule ambiguë) |
| `0.1/yr` (unit `1/yr`) | 0.1 |
| `3.2 µW/m³` (unit `μW/m³`) | 3.2 |

### 3.4 Champ `calc`

- Syntaxe : nombres (y compris `1e5`), opérateurs `+ - * / **`, parenthèses, virgules d'argument et les identifiants de cette liste blanche, sans préfixe `Math.` : `PI E sqrt cbrt pow exp log log10 log2 sin cos tan asin acos atan atan2 sinh cosh tanh abs min max floor round erf erfc`.
- Aucune variable, aucune affectation, aucun autre identifiant. Le validateur rejette tout identifiant hors liste.
- Évaluation : `new Function(...NOMS, '"use strict"; return (' + calc + ');')(...VALEURS)`, avec `Math[nom]` pour chaque nom et une implémentation de `erf` et `erfc` (Abramowitz et Stegun 7.1.26, erreur < 1,5×10⁻⁷) fournie par le validateur.
- Contrôle : `|calc − ans| ≤ 0,005 × |ans|` (arrondi à 3 chiffres significatifs). Sinon, erreur bloquante « key mismatch ».
- `calc` donne la valeur dans l'unité affichée. Pour d17 (`unit:"×10⁶ m³"`, `scale:6`) : `calc:"PI*(4.6e3/0.766)**2*0.12/0.75/1e6"` vaut 18,13, et `ans:18.1`.

Exemples vérifiés en Node :

| Exercice | `calc` | Valeur | `ans` |
|---|---|---|---|
| s4 | `2/3*(log10(3e10*5e4*1.5e4*2)-9.1)` | 7,035 | 7.04 |
| f9 | `6.0e24/(4/3*PI*6.371e6**3)` | 5539 | 5540 |
| w12 | `PI*sqrt(9.8*50)/(2*7.27e-5)/1e3` | 478,3 | 478 |
| c5 | `2*PI*sqrt(0.9*80/9.8)` | 17,03 | 17.0 |
| w10 (`scale:-8`) | `0.0123*(6371/385000)**3*1e8` | 5,574 | 5.57 |

### 3.5 Facteur d'échelle `scale`

- Le moteur accepte la saisie `v` si `v` est dans la tolérance de `ans`, OU si `v / 10^scale` est dans la tolérance de `ans`.
- Sous le champ, le moteur affiche une aide (classe `.unit-help`) : « Enter the number in ×10⁶ m³ (e.g. 18.1), or the full value (e.g. 1.81e7) ». Pour `scale:-2` : « Enter a percentage (e.g. 25) or a fraction (e.g. 0.25) ».
- Les énoncés NE DOIVENT PAS contredire l'unité (cas w10 : « Give the value ×10⁸ » face à l'unité « ×10⁻⁸ »).
- Exercices concernés au minimum : d17 (`scale:6`), d23 (`scale:-2`), w10 (`scale:-8`), t9 (`scale:21`).

### 3.6 Leçon (`module.lessons[]`)

Champs existants inchangés : `id`, `title`, `mins`, `kind`, `summary`, `intro`, `key`, `sections`, `widget`, `widgetAfter`, `examples`, `mistakes`, `research`, `oral`, `connects`, `src`.

Nouveaux champs et règles :
- `src` DOIT être présent. Une leçon qui ne vient pas du cours porte `src:"Beyond the notes (Auteur année)"` et `beyond:true`.
- `beyond` (booléen, facultatif) : le moteur affiche un badge « Beyond the course » (classe `.badge-beyond`).
- `examples` DOIT contenir au moins un exemple résolu (sauf la leçon `map`).
- Les encadrés `research` DOIVENT citer au moins une référence (auteur, année) et PEUVENT donner un exemple postérieur à 2018.
- Les SVG statiques sont autorisés dans `sections[].b`. Ils utilisent `currentColor` et `var(--...)` pour rester lisibles en sombre, et portent `role="img"` avec un `aria-label`.

### 3.7 Item de drill (`COURSE.drill[]`)

Champs : `id`, `cat`, `mod`, `lesson`, `q`, `a`, `follow`, `followA`, plus :
- `rubric` : tableau de 3 à 5 critères, obligatoire pour tout nouvel item, et à ajouter à tous les items existants.
- `mins` : durée du minuteur en minutes (facultatif). Par défaut : `Derive` 5, `Estimate` 3, `Hertz` 3, toute autre catégorie 2.
- `mod` et `lesson` deviennent facultatifs pour la catégorie `Hertz`. Le moteur DOIT gérer leur absence (pas de pastille de module, couleur `--accent`).

### 3.8 Catégorie « Hertz » du drill

- `cat:"Hertz"`, ids `h1` à `h15`, dans `content/drill.js`.
- 12 à 15 questions de physique générale reliée à la Terre, du type entretien Hertz : ordres de grandeur, physique élémentaire, transfert d'une idée d'un domaine à un autre. Exemples de thèmes : pourquoi le ciel est bleu, pourquoi Jupiter n'a pas de tectonique des plaques, énergie d'un ouragan, hauteur maximale d'une montagne, pourquoi la Terre a un champ magnétique, temps de refroidissement d'une tasse de café par diffusion.
- Chaque item a une réponse modèle chiffrée, une relance et une grille `rubric`.
- Le filtre de catégorie du drill l'affiche comme les autres catégories.

### 3.9 Préfixes d'ids pour les nouveaux éléments

Les ids existants ne changent pas. Remarque : des ids identiques existent déjà entre les exercices de `deformation.js` (d10 à d30) et le drill (d10 à d30). On les tolère, car ce sont deux espaces de noms distincts (`S.p` et `S.d`). Les NOUVEAUX ids DOIVENT être uniques sur l'ensemble du site, tous espaces confondus.

| Fichier | Propriétaire | Nouvelles leçons | Nouveaux exercices | Nouveaux items de drill |
|---|---|---|---|---|
| `content/foundations.js` | thermal | `found-<slug>` (ex. `found-notation`, `found-geomag`) | `f10`, `f11`, … | interdit |
| `content/thermal.js` | thermal | `thermal-<slug>` | `t14`, `t15`, … | interdit |
| `content/continuum.js` | cont | `cont-<slug>` | `c16`, `c17`, … | interdit |
| `content/ice.js` | cont | `ice-<slug>` | `i12`, `i13`, … | interdit |
| `content/crust.js` | crust | `crust-<slug>` | `k17`, `k18`, … | interdit |
| `content/deformation.js` | crust | `defm-<slug>` | `d36`, `d37`, … | `dd11`, `dd12`, … |
| `content/seismology.js` | seis | `seis-<slug>` (ex. `seis-stats`, `seis-spectra`, `seis-explore`) | `s13`, `s14`, … | interdit |
| `content/waves.js` | seis | `wave-<slug>` | `w15`, `w16`, … | interdit |
| `content/volcanology.js` | volc | `volc-<slug>` (ex. `volc-frag`) | `v17`, `v18`, … | interdit |
| `content/synthesis.js` | synth | `synth-<slug>` (ex. `synth-inverse`) | `y7`, `y8`, … | interdit |
| `content/drill.js` | synth | interdit | interdit | `x1`, `x2`, … (toute catégorie sauf Hertz) ; `h1` à `h15` (Hertz) |

`<slug>` : lettres minuscules, chiffres et tirets. Le routeur accepte les tirets (`#les-seis-stats`).

### 3.10 Modèle de données de progression (version 2)

Clé localStorage : `ema-progress-v2`. Toutes les dates sont des chaînes `YYYY-MM-DD` en heure locale ; les horodatages sont en ISO 8601.

```js
{
  v: 2,                          // version du schéma, entier
  created: "2026-12-02T10:00:00.000Z",
  updated: "2026-12-02T10:05:00.000Z",
  p: {                           // exercices, clé = id d'exercice
    "s4": {
      a: 3,                      // nombre total de soumissions (entier >= 0)
      c: true,                   // au moins une réussite au premier essai (compteur "solved")
      s: ["2026-11-28", "2026-12-02"], // jours distincts de réussite au premier essai, triés, 10 au plus
      box: 2,                    // boîte de Leitner, entier 0..5
      due: "2026-12-05",         // prochaine révision, ou null
      last: "2026-12-02",        // dernier jour de tentative
      flag: { at: "2026-12-02", v: "7.04" } // facultatif : « I think the reference answer is wrong »
    }
  },
  l: { "source": "2026-12-01" }, // leçons terminées : id -> jour de complétion
  d: {                           // drill, clé = id d'item
    "d20": {
      r: "s",                    // dernière note : "n" (Nailed), "s" (Shaky), "m" (Missed)
      box: 2, due: "2026-12-05", last: "2026-12-02",
      k: 4,                      // nombre de notations
      notes: "u = GR^2/8mu ..."  // notes de l'étudiant, 2000 caractères au plus
    }
  },
  o: { "s12": { at: "2026-12-02", ok: 4, n: 5 } }, // dernières grilles d'oral : critères cochés / total
  log: { "2026-12-02": { a: 12, ok: 9 } },         // activité par jour, 120 jours au plus
  last: "source"                 // dernière leçon ouverte, ou null
}
```

Règles de maîtrise :
- Réussite au premier essai : la première soumission sur une carte d'exercice affichée, juste, sans solution révélée et avec au plus un indice ouvert. Une bonne réponse après un échec, après la révélation ou avec deux indices ou plus ne compte pas. Elle donne « Correct » sans crédit.
- Un exercice est « maîtrisé » quand `s` contient au moins 2 jours distincts. Un exercice est « résolu » quand `c` est vrai.
- Pourcentage d'un module = exercices `num` et `mc` maîtrisés / exercices `num` et `mc`. Les oraux sont comptés à part (« x / y orals self-rated »).
- États : « Not started », « Attempted », « Familiar » (≥ 35 %), « Proficient » (≥ 70 %), « Mastered » (100 %). Un état « Mastered » redescend à « Proficient » si au moins un exercice du module est en retard de plus de 14 jours sur `due`.
- Une leçon est terminée par le bouton « Mark complete » ou par une réussite au premier essai sur un exercice de cette leçon. Le bouton « Next » NE DOIT PAS marquer la leçon.
- Un oral compte comme réussi si l'étudiant coche au moins `ceil(0,75 × n)` critères sur `n` (3 sur 3, 3 sur 4, 4 sur 5).

Boîtes de Leitner (exercices et drill) :

| Boîte | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Intervalle (jours) | 0 (nouveau) | 1 | 3 | 8 | 20 | 50 |

- Exercice réussi au premier essai : `box = min(5, box + 1)`.
- Exercice raté au premier essai, ou solution révélée avant toute réussite : `box = 1`.
- Drill : Nailed : `box = min(5, box + 1)` ; Shaky : `box = 2` ; Missed : `box = 1`.
- Après chaque mise à jour : `due = aujourd'hui + intervalle[box]`.
- La file « Due today » contient les éléments dont `due <= aujourd'hui`, triés par `due` croissant puis par boîte croissante.

Validation au chargement (fonction `validateState(obj)`) :
- Si `obj` n'est pas un objet : état vide.
- `p`, `l`, `d`, `o`, `log` DOIVENT être des objets simples (ni `null`, ni tableau) ; sinon `{}`.
- Chaque entrée est nettoyée champ par champ : entiers bornés (`a >= 0`, `box` dans 0..5), booléens, dates conformes à `/^\d{4}-\d{2}-\d{2}$/` (sinon `null`), tableaux tronqués, chaînes tronquées. Une entrée irrécupérable est supprimée. Les ids inconnus du contenu sont conservés.
- Si `JSON.parse` échoue : le texte brut est copié sous la clé `ema-progress-corrupt`, l'état repart vide, et une bannière `.banner.warn` propose « Download the unreadable data » et « Start fresh ».
- `route()` est entouré d'un `try/catch`. Une exception affiche un panneau d'erreur avec un lien vers l'accueil et vers `#progress`, jamais une page blanche.

Migration depuis `ema-progress-v1` :
- Au démarrage, si `ema-progress-v2` est absent et `ema-progress-v1` présent, on migre puis on écrit `ema-progress-v2`. On NE DOIT PAS effacer `ema-progress-v1` (retour arrière possible).
- `p[id] = {c, a}` devient `{a, c, s: [], box: c ? 1 : 0, due: aujourd'hui, last: null}`. Les anciennes réussites ont pu être obtenues après plusieurs essais : elles restent « résolues » mais pas « maîtrisées », et reviennent en révision.
- `l[id] = true` devient `l[id] = jour de migration`.
- `d[id] = "n" | "s" | "m"` devient `{r, box, due, last: null, k: 1}` avec `n` : box 2, due = aujourd'hui + 3 ; `s` : box 2, due = aujourd'hui ; `m` : box 1, due = aujourd'hui.
- `last` est repris tel quel s'il désigne une leçon existante.

### 3.11 Export, import et réinitialisation

Format du fichier exporté, nommé `ema-progress-YYYY-MM-DD.json` :

```json
{
  "app": "earth-mechanics-academy",
  "kind": "progress",
  "v": 2,
  "exported": "2026-12-02T10:05:00.000Z",
  "counts": { "problems": 42, "lessons": 18, "drill": 12 },
  "data": { "v": 2, "p": {}, "l": {}, "d": {}, "o": {}, "log": {}, "last": null }
}
```

- Export : bouton « Export my progress » sur la route `#progress`. Le fichier est produit par `Blob` et un lien `download`. Le moteur enregistre la date sous `S.exported` et l'affiche.
- Import : bouton « Import progress » (input `type="file"`, `accept="application/json,.json"`). Le moteur accepte l'enveloppe ci-dessus, un état v2 nu ou un état v1 nu. Il migre si besoin, valide avec `validateState`, puis affiche un résumé (« 42 problems, 18 lessons, 12 drill cards ») et demande confirmation. L'import REMPLACE l'état. Avant de remplacer, il copie l'état courant sous `ema-progress-backup`.
- Fichier invalide : message « This file is not an Earth Mechanics Academy progress file. Nothing was changed. »
- Réinitialisation : bouton « Reset all progress » (classe `.btn.danger`), avec confirmation explicite. Une copie est faite sous `ema-progress-backup` avant l'effacement.
- Aller-retour : export puis import DOIT restituer un état égal (comparaison JSON des champs `p`, `l`, `d`, `o`, `log`, `last`).

### 3.12 Routes et classes partagées entre moteur et interface

Nouvelles routes (moteur) : `#progress` (tableau de bord, export, import, réinitialisation), `#formulas` (fiche de formules qui agrège tous les champs `key`, imprimable), `#practice-due` (révision espacée du jour). Toute route inconnue affiche « Page not found » (classe `.notfound`) avec un lien vers l'accueil.

Markup statique ajouté par l'interface dans `index.html` :
- `<a class="skip-link" href="#view">Skip to content</a>` en premier élément focalisable ;
- `#view` porte `tabindex="-1"` ;
- `<div id="live" class="sr-only" role="status" aria-live="polite"></div>` ;
- liens du haut vers `#progress` (`data-r="progress"`) et `#formulas` (`data-r="formulas"`) ;
- tout compteur de progression porte `data-stat="solved"`, y compris un compteur compact visible en mobile. Le moteur met à jour tous les éléments `[data-stat="solved"]`.

Classes que le moteur émet et que l'interface stylise :

| Classe | Usage |
|---|---|
| `.fb.ok`, `.fb.no`, `.fb.near` | retour juste, faux, bon ordre de grandeur |
| `.fb .ref` | valeur de référence et écart relatif, après 2 essais faux |
| `.fb .diag` | diagnostic : ×10ⁿ, ×2, ×½, ×π, ×1000, signe |
| `.why` | explication du distracteur choisi |
| `.report-btn` | « I think the reference answer is wrong » |
| `.hint .hint-lvl` | étiquette « Hint 1 of 3 · Physics », « Equation », « Numbers » |
| `.unit-help` | aide d'unité sous le champ numérique |
| `.choice.right`, `.choice.wrong` | état des choix après vérification |
| `.lvl-pill`, `.skill-text` | niveau en pastille, compétence en texte secondaire |
| `.rubric` | `fieldset` de cases à cocher pour un oral |
| `.due-badge`, `.box-pips` | échéance et boîte de Leitner |
| `.badge-beyond` | leçon hors cours |
| `.banner.warn` | stockage illisible, import refusé |
| `.progress-page`, `.dash-grid`, `.dash-card`, `.weak-list`, `.io-row` | tableau de bord et export |
| `.btn.danger` | réinitialisation |
| `.formula-sheet` | fiche de formules, avec `@media print` |
| `.notfound` | route inconnue |
| `.sr-only` | texte réservé aux lecteurs d'écran |
| `.mock` | mode examen blanc du drill |
| `.map-list` | liste textuelle des liens de la carte |

## 4. Sections par squad

Chaque critère d'acceptation est testable. « V » renvoie au validateur, « S » au test de fumée, « R » à une relecture (Paul pour la science, Chloé pour le code).

### 4.1 Squad Moteur d'apprentissage (engine) · Inès Carvalho · `app.js`

Travail :
1. `parseNum` selon § 3.3, exposée sous `window.EMA.parseNum`. Gestion de `scale` (§ 3.5) et des tolérances par compétence (§ 3.2).
2. QCM : mélange de l'ordre à chaque affichage de carte, `ans` remappé, lettres A à D réattribuées. Navigation par flèches avec tabindex mobile sur le `role="radiogroup"`. Après vérification, affichage de `why[choix]` et des classes `.choice.right` / `.choice.wrong`.
3. Feedback : diagnostic du rapport `v/ans` (puissance de dix à 5 % près, ×2, ×½, ×π, ×1/π, ×2π, ×1000, signe opposé). Après 2 essais faux : valeur de référence et écart relatif, puis bouton `.report-btn` qui écrit `p[id].flag`.
4. Indices gradués avec étiquette `.hint-lvl` (Physics, Equation, Numbers). Plus d'un indice ouvert retire le crédit de premier essai.
5. Progression v2 (§ 3.10) : premier essai, maîtrise à 2 jours distincts, Leitner, `validateState`, migration v1, bannière de stockage illisible, `try/catch` autour de `route()`.
6. Route `#progress` : activité des 30 derniers jours (depuis `log`), taux de réussite par module et par niveau, les 3 leçons les plus faibles avec lien direct, compteur de drill par module, export, import, réinitialisation (§ 3.11). Route `#practice-due` : file « Due today ». Révision mixte : les éléments dus d'abord.
7. Drill : filtres « Due », « Missed + Shaky », « Never seen » en plus des catégories ; notes conservées par item (`d[id].notes`) ; « Skip » ne les efface plus ; noter ne fait plus avancer : un bouton « Next » distinct ; minuteur selon `mins` ou la catégorie ; mode « Mock exam » (classe `.mock`) de 5 questions sans révélation avant la fin, puis bilan ; grille `rubric` ; prise en charge de `cat:"Hertz"` sans `mod`.
8. Oraux : grille `rubric` en `fieldset.rubric`, seuil `ceil(0,75 n)`, comptage séparé des oraux.
9. Leçons : complétion par « Mark complete » ou par réussite au premier essai ; « Check your understanding » trie les exercices de la leçon par `lvl` croissant ; insertion des exercices portant `after` ; badge `beyond`.
10. Accessibilité : à chaque route, `document.title = "<titre> · Earth Mechanics Academy"`, focus sur le `h1` (tabindex −1), annonce dans `#live` ; retours `.fbz` et minuteur annoncés ; Échap ferme le menu et rend le focus à `#menuBtn` ; focus sur le premier lien à l'ouverture et `inert` sur `#view` pendant l'ouverture ; `aria-label` et `aria-valuetext` sur les curseurs.
11. Routeur : page « Page not found » ; position de défilement mémorisée par hash et restaurée au retour arrière ; nettoyage par route (`clearInterval`, `cancelAnimationFrame`, `removeEventListener`).
12. Widgets : tsunami (Play avec temps dans une variable JS, légende HTML sous le canvas, graduations verticales, 3 graduations sous 500 px, zone terrestre grisée, λ dérivée de la largeur de source, arrivées mesurées de la même façon, subsidence ≈ −0,8 m) ; tides (marqueur borné, trois régimes selon r = aΩ/c, schéma polaire Terre-Lune, Ω_M = Ω − ω = 7,03×10⁻⁵ s⁻¹ aligné sur la leçon) ; isostasy (`xlim` adapté, valeurs Fc et Fm, point σh = 0) ; magnitude (« Δσ ≈ (2/π)μD/W », « duration ≈ L/v_r, unilateral », W borné par L et signalé) ; mogi (curseur d'incidence, franges en ligne de visée, alerte hors validité) ; cooling (ΔT = 1300 K, note sur l'aplatissement après ~80 Ma) ; map (`role="group"`, `aria-label` par nœud, liste `.map-list`).
13. Accueil : légende « distance ≈ 8 km per second of S − P ».
14. Fiche de formules `#formulas` et champ de recherche plein texte sur les titres, résumés et clés des leçons.

Critères d'acceptation :
- [S] La table de saisie du § 3.3 passe entièrement.
- [S] d17 accepte `18.1` et `1.81e7` ; d23 accepte `25` et `0.25` ; w10 accepte `5.57` et `5.6e-8`.
- [S] Sur 20 affichages du même QCM, la bonne réponse occupe au moins 2 positions différentes.
- [S] Un QCM raté puis réussi ne passe pas l'exercice en « solved ».
- [S] Avec `localStorage['ema-progress-v1'] = '{"p":null,"l":5}'`, la page affiche l'accueil, sans erreur console. Même chose avec `'{'`, `'[]'`, `'null'`, `'{"v":2,"p":{"s4":{"box":99}}}'`.
- [S] Un état v1 valide est migré : `ema-progress-v2` existe, `ema-progress-v1` est intact.
- [S] Export puis import restitue un état égal.
- [S] Après un changement de route, `document.title` change et `document.activeElement` est le `h1`.
- [S] Le bouton Play du tsunami fait avancer le curseur de temps d'au moins 1 min en 2 s.
- [S] Échap ferme le menu mobile.
- [S] `#nope` affiche « Page not found ».
- [R] Aucun `setInterval`, `requestAnimationFrame` ou écouteur `resize` ne survit à un changement de route.

### 4.2 Squad Interface (ui) · Théo Nguyen · `index.html`

Travail :
1. Retirer `text-transform:uppercase` de `.readout span` et de tout libellé qui contient un symbole. Garder les majuscules seulement sur `.eyebrow`, qui ne contient pas de symbole.
2. Ajouter le markup du § 3.12 : lien d'évitement visible au focus, `tabindex="-1"` sur `#view`, région `#live`, liens `#progress` et `#formulas`, compteur compact mobile `data-stat="solved"`.
3. Styler toutes les classes du § 3.12, en clair et en sombre, avec des tokens CSS existants ou nouveaux sur `:root`.
4. Contraste : bordures de contrôle à au moins 3:1 (nouveau token `--line-strong`, par exemple `#8A968F` en clair). Cases `.sq` d'au moins 24 px (28 px sous 920 px). Focus visible sur tous les nouveaux contrôles.
5. `textarea` et `input` à 16 px au moins (pas de zoom iOS).
6. Scripts : `defer` sur KaTeX, sur les contenus et sur `app.js`, en gardant l'ordre. Le script en ligne `window.COURSE=...` reste avant eux. Squelette « Loading… » dans `#view`.
7. KaTeX : attributs `integrity` et `crossorigin` (version 0.16.9 inchangée). Favicon SVG en ligne (data URI) et `meta name="description"`.
8. Styles d'impression pour `.formula-sheet`.

Critères d'acceptation :
- [S] Le premier Tab focalise `.skip-link` ; Entrée amène le focus dans `#view`.
- [S] Dans le widget tides, le texte du readout contient « c = √(gH) » en minuscules.
- [S] Aucune cible `.sq`, `.choice` ou bouton de moins de 24 × 24 px à 390 px.
- [S] Aucun débordement horizontal à 390 px sur les routes `#home`, `#les-stress`, `#les-tsunami`, `#practice-defm`, `#drill`, `#progress`, `#formulas`.
- [R] Toutes les nouvelles classes ont un rendu correct en sombre.

### 4.3 Squad Contenu : règles communes aux six ingénieurs

Pour chaque fichier possédé :
- `calc` sur 100 % des `num` ; `why` sur 100 % des `mc` ; au moins 2 indices gradués sur au moins 90 % des exercices de niveau 2 ou 3 ; `rubric` sur 100 % des `oral`.
- Au moins 3 exercices de niveau 1 (Concept) par module : « quel terme domine », « que se passe-t-il si… », « quel graphe correspond ».
- Positions des bonnes réponses de QCM équilibrées (≤ 40 % par position dans le fichier).
- Chaque leçon a au moins un exercice et un exemple résolu. Aucun exercice ne reprend les données d'un exemple résolu.
- `src` sur chaque leçon ; au moins une référence (auteur, année) dans chaque encadré `research`.
- Notation harmonisée selon la leçon `found-notation` : μ (ou G) module de cisaillement, η viscosité, f frottement (μ_f toléré dans crust), k perméabilité, κ diffusivité, ν Poisson. Quand une leçon garde une notation locale, elle le dit en une phrase.
- Exercices `Estimate` ou `Scaling` : pas de `tol` < 0,10.

### 4.4 seis · Dr. Amara Okonkwo · `content/seismology.js`, `content/waves.js`

Travail : s4 (`ans:7.04`, M0 = 4,5×10¹⁹ N m) ; leçons `seis-stats` (Gutenberg–Richter b ≈ 1, Omori–Utsu, Båth), `seis-spectra` (spectre ω⁻², fréquence coin, Brune, énergie rayonnée), `seis-explore` (Snell, réfraction critique, coefficient de réflexion, fonctions récepteur) ; beachballs SVG et exercices de lecture ; section « Limits of η = b » (Kajiura) ; étalement 2D ; problème en chaîne source → tsunami → côte ; marées avec Ω_M = Ω − ω ; facteur 3/4 de la limite inversée ; w3 et swe harmonisés ; w10 (`scale:-8`) ; w12 (`ans:478`) ; flexgrav (domaine de validité) ; s1, s7, s8, s9, Lehmann, p sphérique, période du tsunami ; `beyond:true` sur les leçons hors cours.

Critères : [V] seismology compte au moins 25 exercices ; chaque nouvelle leçon a au moins 3 exercices ; [V] `calc` de s4 vaut 7,04 à 0,5 % près ; [R] les nombres des leçons marées et tsunami sont recalculés.

### 4.5 crust · Dr. Lukas Brenner · `content/crust.js`, `content/deformation.js`

Travail : V/(πD) présenté comme γ̇ d'ingénieur, ε̇13 = V/(2πD) ; d16 restreint au cas 2-D ; k2 (3 km, ρc = 2700, 13,5 km) et d23 (nouvelles données) ; d17 avec `scale:6` ; Byerlee bilinéaire ; anomalies gravimétriques dans `isostasy` ; au moins 4 exercices Okada, LOS, moindres carrés, cercle de Mohr, ΔCFS ; signes de volterra et de Terzaghi ; drainage par les deux faces ; Mariana, Groenland, Tohoku 150 s ; magmasrc « sphere only » ; μ' défini ; m défini ; θ0 et v0 définis ; ridge push cohérent avec continuum ; rate-and-state (afterslip, L_b) ; questions de récupération `after` dans les leçons longues de deformation ; leçon `strain` avec exercice ; `src` sur strain, anderson, friction. Le GNSS vertical dans crust.js suit la formulation du besoin 173.

Critères : [V] aucune leçon de crust ou defm sans exercice ; [V] d17 a `scale:6` et `calc` ; [R] k2 et d23 n'ont plus les données des exemples.

### 4.6 volc · Dr. Sofía Mendieta · `content/volcanology.js`

Travail : leçon eruption corrigée (ū = GR²/(8μ) ≈ 0,125 m/s, u_vent ≈ 70 m/s, paragraphe sur l'évent bloqué et le seuil ≈ 670 kg m⁻² s⁻¹) ; leçon `volc-frag` (critères de fraction de vide, de taux de déformation, de surpression) ; au moins 3 exercices HW4 (dont L ∝ H⁴ et la durée T) ; au moins 3 exercices HW8 P1 (force sur les flancs, A_a/A_v ≈ p_v/(2p_a), u_a exact) ; β_f en deux temps ; chamber nuancé ; columns (`src`, Mastin) ; mogi court qui renvoie à magmasrc ; mistakes sur chamber, eos, eruption ; Henry-type ; nuance basalte/rhyolite ; « area 5–50×, radius 2–7× » ; Bruce et Huppert ; leçon melting avec exercice.

Critères : [V] volc compte au moins 24 exercices ; [V] `volc-frag` a au moins 3 exercices ; [R] tous les nombres de la leçon eruption sont recalculés.

### 4.7 thermal · Dr. Kenji Watanabe · `content/thermal.js`, `content/foundations.js`

Travail : f9 (`ans:5540`) ; flux moyen 90 mW/m² (continents ≈ 65, océans ≈ 100) ; 56 km contre 130 km ; deux formes de la profondeur de peau ; 6 à 10 exercices sur `numbers` ; exercices erfc, 2,32√(κt), ridge push, Rayleigh–Taylor ; trois épaisseurs de lithosphère ; HW7 P1 (dorsales et climat) ; leçon `found-notation` (glossaire, relié depuis chaque leçon par les contenus via `connects`) ; leçon `found-geomag` ; t11 et t12 reformulés ; ridge push (formule, ΔT = 1200 K) ; granite 2–3 μW/m³ ; validité du modèle HW6 ; Kelvin ; Péclet ; src de timescales ; f8 remplacé par une question post-sismique ; GNSS vertical ; section « What Kelvin didn't know » (radiogénique, U-Pb).

Critères : [V] thermal compte au moins 3 exercices Concept ; [V] chaque leçon de foundations a au moins un exercice ; [R] 46 TW / 5,1×10¹⁴ m² ≈ 90 mW/m² apparaît dans `numbers`.

### 4.8 cont · Dr. Elif Şahin · `content/continuum.js`, `content/ice.js`

Travail : i8 (« depth-averaged u₀ = 30 m/yr ») ; i9 (α retiré de l'énoncé ou rigidité donnée) ; γ défini dans icesheet ; tableau « Which law, when? » avec une colonne de convention ; écart au lithostatique distingué du déviateur ; c8 (distracteur remplacé) ; c5 (`ans:17.0`) ; c15 rattaché à navier ; exemple et exercices pour navier, stress, friction (Re du manteau, s_ij, cercle de Mohr) ; 865 MPa ; plaque fléchie (orientation de y) ; τ = 2μ ε̇_xy ; viscosité de la rhyolite ; atténuation λ/2π ; src de constitutive ; massbal (m ice eq. / m w.e., B affine) ; lit z_b(x) et w̃ ; A = B⁻ⁿ ; i10 relié à une leçon d'isostasie ; exercices glacierwaves, subglacial ; exemples massbal et glacierwaves.

Critères : [V] navier, massbal, glacierwaves ont chacune un exemple et un exercice ; [V] c5 porte `calc` ; [R] aucun distracteur de c8 n'est juste.

### 4.9 synth · Dr. Marcus Feld · `content/synthesis.js`, `content/drill.js`

Travail : catégorie Hertz (§ 3.8) ; `rubric` sur tous les items de drill.js ; d20 (ū = GR²/(8μ) ≈ 0,125 m/s, u_vent ≈ 70 m/s) ; d6 (facteur 2, 1,1×10⁻⁷) ; d11 (Kelvin) ; d12 (Mw, E ∝ M0, log E ≈ 1,5 Mw + 4,8) ; d13 (2 à 6 km de fond) ; d26 (exemples dans 4 domaines et grille) ; notation μ, η, f dans le drill ; leçon `synth-inverse` (d = Gm, moindres carrés, régularisation, résolution, courbe en L) ; FFM dans unrest ; surpression ≈ 2T ; src de unrest ; tohoku τ ≈ 150 s ; 4 à 6 problèmes en chaîne ; exercices pour map et research ; Concept en synthèse ; questions de drill defm et seis manquantes (ids `x1`…) ; références (auteur, année) et exemples récents dans les encadrés research de synthesis.js.

Critères : [V] 12 à 15 items `cat:"Hertz"` ; [V] 100 % des items de drill.js ont `rubric` ; [V] synth compte au moins 3 exercices Concept ; [R] d20 et d6 recalculés.

### 4.10 Squad Qualité (tools) · Yasmine Haddad · `scripts/check-content.js`, `scripts/smoke-test.js`, `.github/workflows/pages.yml`, `README.md`, `package.json`

`scripts/check-content.js` (Node pur, sans dépendance) :
- Charge `content/*.js` dans l'ordre de `index.html` avec `vm`, dans un contexte `{window: {COURSE}, COURSE}`.
- Erreurs (code de sortie 1) : ids dupliqués dans un espace de noms ; nouvel id en collision avec un autre espace ; nouvel id qui ne suit pas le § 3.9 ; `lesson`, `connects`, `mod` qui ne pointent sur rien ; `lvl` hors 1..3 ; `type` inconnu ; `mc` sans `choices` ou avec `ans` hors bornes ; `why` de mauvaise longueur ; `num` sans `ans` fini ; `calc` invalide ou en désaccord avec `ans` (§ 3.4) ; `hints` de plus de 3 éléments ; `rubric` hors 3..5 ; `scale` non entier ; chaîne contenant `\(` sans `\)` correspondant.
- Avertissements (code 0) : objectifs O4 à O9 non atteints, `tol` trop serré sur `Estimate`, leçon sans `src`, encadré research sans année.
- Option `--strict` qui transforme les avertissements en erreurs. Option `--json` pour un rapport machine.
- Liste des ids existants figée dans le script (exception aux préfixes du § 3.9).
- Affiche un résumé : modules, leçons, exercices par niveau, part des indices, répartition des positions de QCM.

`scripts/smoke-test.js` (Playwright, déclaré en `devDependencies` avec une version exacte) :
- Sert le dossier en local, ouvre toutes les routes (accueil, chaque module, chaque leçon, chaque practice, `#practice-mixed`, `#practice-due`, `#drill`, `#progress`, `#formulas`, une route inconnue).
- Vérifie : aucune erreur console ni `pageerror` ; table de saisie du § 3.3 ; stockages corrompus ; migration v1 ; aller-retour export/import ; bouton Play ; lien d'évitement ; titre et focus par route ; aucun débordement à 390 px ; mode sombre (`colorScheme: "dark"`).

CI : dans `pages.yml`, avant la construction, `node scripts/check-content.js` (bloquant). Le test de fumée tourne dans un job séparé, non bloquant au départ (`continue-on-error: true`).

README : comment lancer le validateur et le test de fumée, le contrat de schéma en résumé, le lien vers `docs/SPEC.md` et `docs/TEAM.md`, l'export et l'import de la progression.

Critères : [CI] un `calc` volontairement faux fait échouer le workflow ; [CI] le contenu final passe sans erreur ; [R] le validateur tourne en moins de 2 s.

## 5. Dépendances entre squads

| Producteur | Consommateur | Objet |
|---|---|---|
| Contenu | Moteur | champs `why`, `calc`, `scale`, `rubric`, `after`, `beyond`, `mins`, catégorie Hertz |
| Moteur | Interface | classes du § 3.12 |
| Interface | Moteur | markup du § 3.12 (`#live`, `.skip-link`, `data-stat`) |
| seis (leçon tides) | Moteur (W.tides) | Ω_M = 7,03×10⁻⁵ s⁻¹ dans le widget |
| thermal (`found-notation`) | autres contenus | notation de référence |
| Tous | Qualité | respect du § 3 ; le validateur fait foi |

Le moteur DOIT rester compatible avec un contenu qui n'a pas encore les nouveaux champs : absence de `why`, `calc`, `rubric` ou `scale` ne provoque aucune erreur.

## 6. Traçabilité besoin → squad

Squads : engine (Moteur, `app.js`), ui (Interface, `index.html`), seis, crust, volc, thermal, cont, synth (Contenu), tools (Qualité). Deux besoins sont rejetés (72 et 138, voir § 2).

| Index | Gravité | Lieu | Problème (résumé) | Squad |
|---|---|---|---|---|
| 0 | critique | content/seismology.js, exercice s4 (leçon source) | La réponse attendue est fausse d'un facteur 10 sur le moment. La solution écrit M0 = 4,5×10¹⁸ N m, alors que … | seis |
| 1 | majeur | app.js, fonction check() (retour sur les exercices numériques), … | Le retour d'erreur est générique (« Check units and powers of ten ») et ne donne ni la valeur attendue ni … | engine |
| 2 | majeur | content/seismology.js, leçon mechanisms | La lecture des beachballs (quadrants, axes P/T, faille inverse, normale, décrochement) est enseignée … | seis |
| 3 | majeur | content/seismology.js, module entier | Des notions incontournables à l'examen de qualification sont absentes : loi de Gutenberg-Richter (b ≈ 1), loi … | seis |
| 4 | majeur | content/seismology.js, leçon tsunami, intro et section « When does … | La condition η = b n'est justifiée que par cτ/λ ≪ 1 et par l'incompressibilité. Deux effets importants pour … | seis |
| 5 | majeur | content/seismology.js, leçon tsunami, section « Splitting » (« In 1D … | Tout le traitement est 1D. Pour un tsunami transocéanique comme Chili 2010 vers le Japon, l'amplitude chute … | seis |
| 6 | majeur | content/seismology.js, exercices s10 et s8 (niveau 3 « Extend ») | Les exercices de niveau Extend sont des applications directes de formule (s10 : (7π/16)μD/r en une ligne). … | seis |
| 7 | majeur | Exercice oral s12 et questions d12/d13/d27 (drill.js), auto-évaluation | L'auto-évaluation binaire (« I covered the key points ») ne donne aucune grille. Pour d27 (Tohoku avec un … | synth |
| 8 | majeur | content/crust.js, leçon cycle (section « Interseismic: a locked fault … | Le module crust écrit « the peak strain rate is V/(πD) » (0,74 μstrain/an) sans dire qu'il s'agit de la … | crust |
| 9 | majeur | content/deformation.js, exercice d16 et leçon postseis (section « … | La bonne réponse affirme qu'une faille décrochante à glissement imposé dans un demi-espace de Maxwell … | crust |
| 10 | majeur | content/deformation.js, leçons volterra et interseis, et liste des … | Les formules d'Okada ne sont évoquées qu'en une phrase. Aucun exercice ne porte sur : une dislocation … | crust |
| 11 | majeur | content/crust.js, leçon poro (c = k/(μS)) ; content/deformation.js, … | Les mêmes symboles changent de sens d'une leçon à l'autre. μ est la viscosité du fluide dans crust/poro et le … | crust |
| 12 | majeur | content/crust.js, exercice k2 comparé à l'exemple « Mountain root » … | k2 reprend mot pour mot l'exemple résolu (4 km, ρc = 2800, ρm = 3300, réponse 22,4 km). d23 est le même … | crust |
| 13 | majeur | content/deformation.js, exercice d17 (unit : « ×10⁶ m³ ») | La réponse attendue est 18,1 dans l'unité « ×10⁶ m³ ». Un étudiant qui saisit la valeur SI naturelle, 1.81e7 … | crust |
| 14 | critique | content/drill.js item d20 (« Estimate how fast magma exits the vent … | Erreur arithmétique héritée de la lecture 16 et présentée comme une réponse modèle d'oral. On lit « u∼GR²/μ ≈ … | volc |
| 15 | majeur | content/volcanology.js leçon eruption (section steady flow, puis « … | Les deux estimations de l'évent sont présentées côte à côte sans être réconciliées. La première suppose p_v = … | volc |
| 16 | majeur | content/volcanology.js leçon rheology (section « Lava flows as thin … | HW4 (coulées de lave, 100 points) n'a aucun exercice. La leçon ne donne que u et l'équation en h. Les deux … | volc |
| 17 | majeur | content/volcanology.js leçon eruption, section gas-thrust, et … | HW8 problème 1 (50 points) n'est testé que par v7, qui se réduit à √(X₀RT). Rien n'exerce l'étape clé, la … | volc |
| 18 | majeur | content/volcanology.js leçon eos, section « Fragmentation » | La fragmentation, la lacune la plus attendue par un jury de volcanologie physique, se réduit à un paragraphe, … | volc |
| 19 | majeur | content/synthesis.js leçon unrest (sections 1 à 6 et champ research), … | La prévision reste qualitative. Il n'y a ni méthode FFM (Voight 1988 : l'inverse du taux de sismicité ou de … | synth |
| 20 | majeur | content/volcanology.js leçons chamber (section « Gas makes magma … | Le lien central entre 15a et 15b (l'EOS donne β_f, qui fixe T et ΔM) est annoncé mais jamais calculé. Aucun … | volc |
| 21 | majeur | content/foundations.js, leçon numbers, ligne « Surface heat flow » | La valeur « ~70 mW/m² (46 TW total) » est incohérente : 46×10^12 W / 5,1×10^14 m² ≈ 90 mW/m². 70 mW/m² est … | thermal |
| 22 | majeur | content/foundations.js, leçon timescales, section « Diffusion length … | √(κt) = 56 km à 100 Ma est présenté comme l'épaisseur de la vieille lithosphère. Cela contredit la leçon … | thermal |
| 23 | majeur | content/foundations.js, leçon timescales (« one day gives ~30 cm, one … | La leçon timescales emploie √(κt) avec t = période et la leçon transient emploie δ = √(2κ/ω) = √(κP/π), soit … | thermal |
| 24 | majeur | content/foundations.js, leçon numbers (aucun exercice avec … | La leçon demande de « mémoriser à un chiffre significatif » 22 constantes, mais aucune question de rappel, … | thermal |
| 25 | majeur | content/thermal.js, liste problems (t1 à t13) | Plusieurs résultats centraux du module n'ont aucun exercice : évaluer T(y,t) avec erfc, l'épaisseur thermique … | thermal |
| 26 | majeur | content/foundations.js, leçon structure, section « Lithosphere is a … | La lithosphère y est définie à la fois comme couche « qui se comporte élastiquement sur des millions d'années … | thermal |
| 27 | majeur | content/thermal.js, leçon pgr (sources « Lecture 12 · HW7 ») ; aucune … | Le problème 1 de HW7 (60 pts) est absent : la modulation de la production de lithosphère aux dorsales par les … | thermal |
| 28 | majeur | content/foundations.js (numbers : « Shear modulus μ » ; timescales : … | Le même symbole désigne deux grandeurs d'une leçon à l'autre : μ est le module de cisaillement dans le … | thermal |
| 29 | majeur | content/waves.js, leçons tides et springneap ; exemple « Equatorial … | La leçon tides annonce une période de 12 h 25 min, donc un forçage lunaire à 2(Ω−ω). Pourtant toute la … | seis |
| 30 | majeur | content/ice.js, exercice i9 (lesson iceshelf) | Données surdéterminées et incohérentes. Avec h = 250 m, E = 9 GPa et ν = 0,3, on a D = Eh³/[12(1−ν²)] = … | cont |
| 31 | majeur | content/ice.js, exercice i8 (lesson glacierwaves) | L'énoncé dit « Ice surface speed is 30 m/yr (depth-averaged u₀ ≈ 30 m/yr) ». Or sans glissement et avec n = … | cont |
| 32 | majeur | content/ice.js, leçon icesheet (key et section « Uniform accumulation … | Le paramètre γ apparaît dans l'équation clé et dans H = (γ/a)^{3/8}(aL)^{1/2}, mais il n'est jamais défini. … | cont |
| 33 | majeur | content/waves.js, leçon flexgrav, exemple « Crossover wavelength » … | Extrapolation hors du domaine de validité. c² = gH + DHk⁴/ρ suppose λ ≫ H (eau peu profonde) et λ ≫ h (plaque … | seis |
| 34 | majeur | content/continuum.js, leçon constitutive, tableau « Which law, when? » | Deux lignes voisines utilisent des conventions opposées sans le dire. « Frictional τ = μf(σn − p) » est en … | cont |
| 35 | majeur | content/continuum.js, leçon stress (section « The fix: a tectonic … | Δσ_tect = σh − σv (≈ −79 MPa) est appelé « deviatoric tension ». Or la contrainte déviatorique est s_ij = … | cont |
| 36 | majeur | content/crust.js, leçon friction, section « Coulomb friction » | La loi de Byerlee est réduite à « μf ≈ 0,6–0,85 pour presque toutes les roches » avec une « small cohesion C … | crust |
| 37 | majeur | content/continuum.js (viscous, navier, constitutive, elasticity), … | Collisions de symboles d'un module à l'autre : μ désigne tour à tour la viscosité dynamique (viscous, … | cont |
| 38 | majeur | content/continuum.js, leçon navier (et couverture des leçons stress, … | La leçon Navier–Stokes n'a aucun exemple et aucun exercice. stress n'a aucun exercice sur la décomposition … | cont |
| 39 | majeur | content/continuum.js, exercice c8 (QCM Poisson ν = 0,5) | Le distracteur « A fluid with zero shear modulus » est aussi physiquement correct. Avec G = 0 et K fini, ν = … | cont |
| 40 | majeur | Widget isostasie (app.js W.isostasy, readout) + index.html ligne 214, … | Testé dans Chromium. La mise en majuscules CSS transforme les symboles grecs : le lecteur voit « ΔΣ_TECT » et … | ui |
| 41 | critique | app.js problemCard (type mc) + tous les content/*.js : champ ans des … | Les choix de QCM ne sont jamais mélangés, et la bonne réponse est B (ans=1) dans 30 QCM sur 38 (A : 3, C : 3, … | engine |
| 42 | critique | app.js problemCard → record() et check() | Les essais sont illimités et sans pénalité. Après un ou plusieurs échecs, une bonne réponse met quand même … | engine |
| 43 | majeur | app.js renderPractice (mixed) et renderDrill | Il n'y a aucune répétition espacée. La révision mixte prend 12 exercices, les non résolus d'abord : un … | engine |
| 44 | majeur | content/*.js : champ hints (présent sur … | Seuls 16 exercices sur 147 ont un indice. Les modules crust (16), volc (16), seis (12) et synth (6) n'en ont … | engine |
| 45 | majeur | app.js check() : feedback « Not quite. Check units and powers of ten. … | Le retour sur une réponse numérique fausse est le même quelle que soit l'erreur. On ne sait pas si l'on est … | engine |
| 46 | majeur | content/drill.js d20 (Plinian vent velocity) | Le texte écrit u~GR²/μ≈10³·10⁴/10⁷≈0,1 m/s, mais 10³×10⁴/10⁷ = 1 m/s. La valeur 0,1 m/s suppose le facteur … | synth |
| 47 | majeur | content/drill.js d12 (M9 vs M6) | La réponse donne 10^(1,5×3) sans dire d'où vient 1,5 (log E ∝ 1,5 Mw, E ∝ M0). Elle calcule ensuite M0≈4×10²² … | synth |
| 48 | majeur | app.js problemCard (type oral) et renderDrill (Rate yourself) | L'autoévaluation des oraux est purement déclarative. « I covered the key points » met r.c=true et compte pour … | engine |
| 49 | majeur | Équilibre des niveaux, tous modules (stats des content/*.js) | Le niveau Concept ne compte que 22 exercices sur 147 (15 %), contre environ 66 en Apply et 59 en Extend. Le … | tools |
| 50 | majeur | Leçons sans exercice : numbers, navier, strain, observe, melting, … | 7 leçons n'ont aucun « Check your understanding » et 13 n'ont aucun exemple résolu. Navier-Stokes … | cont |
| 51 | majeur | content/deformation.js : leçons measure à interseis (500 à 720 mots, … | La charge cognitive intrinsèque est très supérieure à celle des autres modules (130 à 490 mots), et il n'y a … | crust |
| 52 | majeur | drill.js d3 (μ = viscosité, G = module de cisaillement), drill.js dd3 … | Le même symbole μ désigne la viscosité, le module de cisaillement ou le coefficient de friction selon le … | synth |
| 53 | critique | app.js, problemCard → getVal : inp.value…replace(/,/g, "") ; testé … | La virgule décimale est supprimée comme un séparateur de milliers. Une réponse juste devient fausse sans … | engine |
| 54 | critique | app.js (S, save, KEY 'ema-progress-v1') ; tout le site | Toute la progression (147 exercices, 69 leçons, 40 auto-évaluations du drill) n'existe que dans le … | engine |
| 55 | majeur | app.js, W.tsunami, bouton .play ; leçon #les-tsunami | Le bouton Play ne fait pas avancer l'animation. Chaque image ajoute dt×3 ≈ 0,05 min au curseur #ts-t, qui a … | engine |
| 56 | majeur | index.html, CSS .readout span{text-transform:uppercase} ; résultats … | Les majuscules forcées changent la physique des intitulés. « c = √(gH) » s'affiche « C = √(GH) » (G est la … | ui |
| 57 | majeur | app.js getVal ; exercices w10 (unité ×10⁻⁸), d17 (×10⁶ m³), t9 (×10²¹ … | Quand la puissance de dix est dans l'unité, la valeur complète est jugée fausse. Pour w10 (réf. 5,6 ×10⁻⁸), « … | engine |
| 58 | majeur | app.js getVal (regex /×\s*10\^?/ et /\*\s*10\^/) ; testé sur c3 | Des notations courantes sont refusées avec « Enter a number ». Le moins Unicode « −0.45 », que le site … | engine |
| 59 | majeur | app.js ligne 18 : Object.assign(S, s) sans validation | Un stockage corrompu ou d'un ancien format fait planter le site. Avec localStorage['ema-progress-v1'] = … | engine |
| 60 | majeur | index.html (absence de lien d'évitement) ; testé sur #les-stress | Au clavier, il faut 27 tabulations pour atteindre le premier lien du contenu : marque, 3 liens du haut, puis … | ui |
| 61 | majeur | app.js route() ; .fbz des problemCard ; .timer du drill | Un utilisateur de lecteur d'écran ne sait pas ce qui se passe. Au changement de route, le focus reste sur … | engine |
| 62 | majeur | app.js W.map, <svg role="img"> contenant des <g role="link" … | role="img" rend le contenu du SVG purement présentationnel. L'arbre d'accessibilité ne montre qu'une soupe … | engine |
| 63 | majeur | Accueil #home, légende du sismogramme (.seis-wrap .src) : « S − P ≈ 8 … | L'unité est incohérente : s/km⁻¹ vaut s·km. La règle correcte est d ≈ 8 km × (t_S − t_P en s), soit 1/(1/V_S … | engine |
| 64 | majeur | index.html : 13 <script> synchrones en fin de body (KaTeX, 11 … | En réseau lent (400 kbit/s, 400 ms de latence), la page met 8,4 s à charger et le contenu principal reste … | ui |
| 65 | majeur | app.js renderDrill ; #drill | Les auto-évaluations Nailed / Shaky / Missed sont enregistrées dans S.d mais ne servent à rien. On ne peut … | engine |
| 66 | majeur | app.js W.tsunami, canvas en mobile iPhone 13 (#les-tsunami) | À 390 px, le libellé « coast » se superpose à la légende « η (m), dotted = seafloor uplift η₀ », qui devient … | engine |
| 67 | majeur | content/seismology.js (6 leçons : waves, rays, source, mechanisms, … | La sismicité statistique est totalement absente. Une recherche de « Gutenberg », « b-value » et « Omori » ne … | seis |
| 68 | majeur | Ensemble du site : seul content/foundations.js (leçon structure) … | Le géomagnétisme est absent : pas de dipôle, pas d'anomalies magnétiques océaniques, pas de paléomagnétisme … | thermal |
| 69 | majeur | content/seismology.js (research des leçons rays et source), … | Les méthodes inverses sont citées partout (« finite-fault inversions », « tomography inverts millions of … | synth |
| 70 | majeur | content/deformation.js (leçon gravity), content/crust.js (une mention … | La gravimétrie n'est traitée que comme une correction de déformation à la Segall (309 µGal/m, Bouguer). Il … | crust |
| 71 | majeur | Ensemble du site (aucune leçon) | La sismologie d'exploration est absente : réflexion et réfraction, coefficient de réflexion, migration, … | seis |
| 72 | majeur | Ensemble du site ; README.md (aucune ressource de code) | Il n'y a aucune composante de calcul ou de code : pas de notebook Python, pas d'exercice « écrivez 10 lignes … | rejeté |
| 73 | majeur | app.js, fonction renderPractice (« Mixed review » : unsolved first, … | Il n'y a aucune répétition espacée. La révision mixte montre d'abord les problèmes non résolus, puis les … | engine |
| 74 | majeur | app.js lignes 16–19 (KEY = "ema-progress-v1", localStorage … | La progression reste dans le localStorage d'un seul navigateur, sans export, import ni réinitialisation. Un … | engine |
| 75 | majeur | content/drill.js (catégories : Explain 15, Estimate 7, Derive 3, What … | Le drill prépare l'examen de qualification mais pas les spécificités de l'entretien Hertz. Ce dernier sonde … | synth |
| 76 | majeur | Encadrés « In research » de tous les modules (par exemple … | Les encadrés de recherche ne citent aucune référence ni aucun auteur, et l'actualité s'arrête vers 2018 … | synth |
| 77 | mineur | content/waves.js, leçon swe (« about 24 h later ») vs exercice w3 (« … | Le même événement, Chili 2010 vers le Japon, est décrit avec deux durées incompatibles : 24 h donne c = 197 … | seis |
| 78 | mineur | content/seismology.js, leçon tsunami, section « Splitting » (« … | Pour λ = 100 km sur 4 km de fond, T = λ/c = 10⁵/198 = 505 s ≈ 8,4 min. Le widget tsunami affiche d'ailleurs « … | seis |
| 79 | mineur | content/seismology.js, leçon rays, section « Discoveries » (Lehmann … | Le texte dit que les arrivées « reflect off a solid inner core ». Or Lehmann a interprété des ondes … | seis |
| 80 | mineur | content/seismology.js, leçon rays, clé p = sin i / v | Cette expression du paramètre de rai vaut en Terre plate. Pour les zones d'ombre du noyau, que la leçon … | seis |
| 81 | mineur | content/seismology.js, exercice s9 | Le distracteur « An explosion » est aussi compatible avec un centre ombré : une source isotrope positive … | seis |
| 82 | mineur | content/seismology.js, exercice s7 et drill.js d13 | « Drawdown first » est présenté comme typique sans nuance. Si la côte se trouve elle-même dans la zone de … | seis |
| 83 | mineur | drill.js d13, followA (« Peak uplift is often >100 km offshore in … | Au large du Japon, le soulèvement maximal se trouve près de la fosse, par 3 à 7 km de fond (c ≈ 170-260 m/s), … | synth |
| 84 | mineur | app.js, W.tsunami (readout) | Le délai d'arrivée du creux est mesuré au front avant (300−175−50 km, soit 6 min), celui de la crête au … | engine |
| 85 | mineur | app.js, W.magnitude | L'étiquette « Stress drop ~ μD/W » ne correspond pas au calcul, qui utilise (2/π)μD/W (décrochement de … | engine |
| 86 | mineur | Écran #practice-seis, en-tête des cartes d'exercice | Deux étiquettes concurrentes s'affichent : le niveau (« Concept ») et la compétence (« Recall ») pour s1 et … | engine |
| 87 | mineur | content/seismology.js, en-tête du module (source: "Lecture 4 · HW2 · … | Les leçons waves, rays, mechanisms et observe ne viennent ni du cours ni de HW2 : ce sont des compléments. … | seis |
| 88 | mineur | content/waves.js, leçon energy (Ẇ ~ ρgA²c) et drill.js d12 | Pour une sinusoïde, le flux moyen vaut ½ρgA²c. Dans d12, l'énergie est assimilée au moment (×3×10⁴) sans … | seis |
| 89 | mineur | content/seismology.js, exercice s8 (tsunami earthquake) | Le séisme tsunamigène lent est introduit sans expliquer sa cause physique : glissement superficiel dans des … | seis |
| 90 | mineur | content/deformation.js, leçon volterra (formule générale u2 de la … | Avec δ = 90°, la formule générale donne u2 = −(s/π)[tan⁻¹ζ + ζ/(1+ζ²)], alors que l'exemple écrit +(s/π)[…] … | crust |
| 91 | mineur | content/crust.js, leçon flexure, section « Trench: Mariana » | Le texte dit « The Mariana outer rise gives x_b = 55 km », alors que la valeur de 55 km correspond à la … | crust |
| 92 | mineur | content/crust.js, leçon isostasy, section « Ice loads (HW1) » | « Greenland's ~2 km summit implies ~2.8 km of ice » : le sommet du Groenland culmine vers 3,2 km. Avec le … | crust |
| 93 | mineur | content/crust.js, leçon cycle, section « Megathrusts (Lecture 4) » | « Rupture lasted about 100 s » sous-estime la durée de la source de Tohoku 2011, d'environ 150 s (160 à 180 s … | crust |
| 94 | mineur | content/deformation.js, leçon magmasrc, section « Mass is conserved, … | Le volume du bombement, 2(1−ν)ΔV, n'est valable que pour une source sphérique. Pour un sill plat, V_uplift ≈ … | crust |
| 95 | mineur | content/crust.js, leçon poro (section « Aquifer pumping » et exemple … | Le temps caractéristique L²/c est donné sans préciser que l'aquitard se draine par ses deux faces : le chemin … | crust |
| 96 | mineur | app.js, widget mogi (readout « C-band fringes (2.8 cm) ») | Le nombre de franges est calculé à partir du soulèvement vertical maximal, floor(umax/2.8). Or l'InSAR mesure … | engine |
| 97 | mineur | content/crust.js, leçon poro, section « Terzaghi consolidation » | La leçon annonce la convention tension positive, puis écrit « Load … suddenly with σ0 », « pore pressure … | crust |
| 98 | mineur | content/crust.js, leçons strain, anderson et friction ; exercices k1 … | Ces trois leçons n'indiquent pas leur source (pas de champ src), contrairement aux autres. Le module ne … | crust |
| 99 | mineur | content/deformation.js, leçon ratestate ; exercices d29 à d32 | Les exercices de rate-and-state ne portent que sur a, b, r_c et la période. Rien sur l'afterslip (v_max, t_c, … | crust |
| 100 | mineur | content/volcanology.js leçon chamber, section « Gas makes magma … | L'affirmation « a few volume percent of bubbles raise β_f by orders of magnitude » est exagérée aux … | volc |
| 101 | mineur | content/volcanology.js leçon columns (pas de champ src) et exercice … | La leçon n'a aucune source dans le cours, rien ne le signale, et elle n'a qu'un exercice trivial (10^0,25). … | volc |
| 102 | mineur | content/volcanology.js leçon mogi contre content/deformation.js leçon … | Doublon : même widget Mogi (widget:"mogi" dans les deux), mêmes formules et même exemple de demi-largeur. La … | volc |
| 103 | mineur | content/deformation.js leçon magmasrc, section « Mass is conserved, … | « The volume of the uplift bulge is 2(1−ν)ΔV » est donné sans la restriction de Segall : ce résultat vaut … | crust |
| 104 | mineur | content/synthesis.js leçon unrest, section « 4. Failure and dike » | « When overpressure exceeds wall strength (a few MPa) » : pour une sphère, la contrainte circonférentielle à … | synth |
| 105 | mineur | content/volcanology.js leçon eos (section Fragmentation, dernière … | La dichotomie « basalte effusif, rhyolite explosive » est trop simple : il existe des éruptions pliniennes … | volc |
| 106 | mineur | content/volcanology.js leçon eos, clé et section Solubility | La loi X_s = s p^½ est appelée « Henry's law », terme des notes. La racine carrée vient de la dissolution de … | volc |
| 107 | mineur | app.js W.mogi (l. 504 à 516), widget des leçons mogi et magmasrc | Le nombre de franges est calculé avec Math.floor sur le déplacement vertical, sans projection en ligne de … | engine |
| 108 | mineur | content/volcanology.js, ensemble des leçons et des problems | Le module volc n'a aucun champ mistakes et aucun hints, alors que defm en a (magmasrc, dikesills, d17). Les … | volc |
| 109 | mineur | content/volcanology.js leçon eruption, section gas-thrust (« widens … | Le texte est ambigu : avec p_v/p_a de 10 à 100, l'aire est multipliée par 5 à 50 et le rayon seulement par 2 … | volc |
| 110 | mineur | content/volcanology.js leçon dikes, section Freezing | Le critère « transit < w²/κ » ignore la chaleur latente et l'advection : un dyke qui coule peut éroder … | volc |
| 111 | mineur | content/synthesis.js leçon unrest (intro, pas de champ src) | L'affirmation « the tide gauge in Lecture 5 was on San Cristóbal » ne figure dans aucun résumé de cours … | synth |
| 112 | mineur | content/thermal.js, leçon lithcool, section « Ridge push » | La formule est écrite \frac{\kappa t}{1} (un « /1 » parasite). Le ΔT n'est pas indiqué, alors que les notes … | thermal |
| 113 | mineur | app.js, widget W.cooling (lignes 532-546) contre content/thermal.js … | Le widget utilise T_m = 1350 °C alors que les leçons et t5 utilisent ΔT = 1300 K, ce qui donne 63 mW/m² à 50 … | engine |
| 114 | mineur | content/drill.js, d11 (« Kelvin estimated Earth's age at ~65 Myr ») … | 65 Ma est le chiffre du cours avec ses paramètres, pas celui de Kelvin. Kelvin (1862) donnait 20–400 Ma … | synth |
| 115 | mineur | content/thermal.js, exercice t11 | L'énoncé est incohérent : « Stokes rise speed of a sphere: a = 1 mm bubble-free olivine crystal settling in … | thermal |
| 116 | mineur | content/thermal.js, exercice t12 (« 400 km head ») et leçon rt (« 600 … | On ne sait pas si 400 km ou 600 km désignent le rayon a ou le diamètre. Dans les notes, a ≈ 600 km est le … | thermal |
| 117 | mineur | content/foundations.js, leçon numbers (tableau) | Le tableau omet des nombres indispensables pour le module thermique : chaleur massique c ≈ 1000–1250 J/(kg … | thermal |
| 118 | mineur | content/foundations.js, leçon scaling (ligne Péclet du tableau) et … | La leçon lithcool néglige la conduction horizontale « par scaling » sans relier ce choix au nombre de Péclet, … | thermal |
| 119 | mineur | content/thermal.js, leçon heat, exemple « Crustal heat production » | 4,2 μW/m³ est présenté comme « typical of granite ». Les granites courants produisent 2–3 μW/m³ ; 4 μW/m³ … | thermal |
| 120 | mineur | content/thermal.js, leçon transient, section « Convecting interior … | La condition de validité du corrigé manque : la solution n'a de sens que si h < kΔT/q0 ≈ 3·1700/0,07 ≈ 73 km. … | thermal |
| 121 | mineur | content/foundations.js, leçon timescales (oral) ; exercice f8 ; … | La même question (solide sismique ou fluide convectif, résolue par le temps de Maxwell) apparaît trois fois … | thermal |
| 122 | mineur | content/foundations.js, leçon timescales, champ src:"Lectures 10, 12" | Le cours 12 traite d'un manteau purement visqueux (Stokes) ; le temps de Maxwell et la viscoélasticité n'y … | thermal |
| 123 | mineur | content/foundations.js, exercice f9 | La réponse attendue est 5520 kg/m³, alors que le calcul exact avec les données de l'énoncé donne 6,0×10^24 / … | thermal |
| 124 | mineur | content/waves.js, leçon tides, section « Two limits, one ratio » | Limite inversée écrite A ≈ −GM_M H/(Ω²R³) : il manque le facteur 3/4. La formule exacte donne la limite … | seis |
| 125 | mineur | content/waves.js, leçon swe (section « Check against data ») et … | Même événement (Chili 2010 vers le Japon, 17 000 km), deux durées : environ 24 h dans la leçon, d'où H ≈ 4 … | seis |
| 126 | mineur | content/waves.js, exercice w10 | La consigne « Give the value ×10⁸ » contredit l'unité affichée « ×10⁻⁸ ». L'étudiant hésite entre saisir 5,6 … | seis |
| 127 | mineur | content/waves.js, exercice w12 | La réponse stockée vaut 481 km. Le calcul exact donne L = π·√490/(2·7,27×10⁻⁵) = π·22,14/1,454×10⁻⁴ = 478 km, … | seis |
| 128 | mineur | content/ice.js, leçon massbal (key et section « The balance ») | « b/ρ in metres of water equivalent » : si ρ est la densité de la glace, comme dans l'équation de continuité, … | cont |
| 129 | mineur | content/ice.js, leçons massbal (b = bilan spécifique) et subglacial … | Collisions de notation. b désigne le bilan de masse puis l'altitude du lit dans le même module. Dans … | cont |
| 130 | mineur | content/ice.js, leçon glaciers (key ε̇ = A(T)τⁿ puis profil en B) | La clé utilise A(T) et le profil de vitesse utilise B, sans relation donnée. L'étudiant ne sait pas que A = … | cont |
| 131 | mineur | content/ice.js, exercice i10 (lesson: "icesheet") | L'exercice d'isostasie (HW1 P3) renvoie à la leçon icesheet, qui ne traite pas l'isostasie. Le lien « Review … | cont |
| 132 | mineur | content/ice.js, leçons massbal, glacierwaves, subglacial, iceshelf ; … | Exercices peu nombreux et mal répartis : - glacierwaves : 1 seul exercice, aucun sur le taux d'amortissement … | cont |
| 133 | mineur | app.js W.tides (marks dans plotSVG) — leçon tides, curseur « Ocean … | Test Playwright : pour H = 0,5 km, r = 6,62 et le point est dessiné en cx = 869 dans une viewBox large de … | engine |
| 134 | mineur | index.html ligne 214 (.readout span{text-transform:uppercase}) — … | La mise en majuscules CSS altère les symboles physiques. On lit « C=√(GH) », « AΩ / C » et surtout « WAVE … | ui |
| 135 | mineur | app.js W.tides, libellé « Regime » | Pour H = 30 km, le widget affiche « Direct (equilibrium-like) » alors que A = 0,987 m ≈ 3,7 A_eq. On est loin … | engine |
| 136 | mineur | app.js W.tides (widget entier) | Le widget ne montre que A/A_eq en fonction de aΩ/c. Il ne visualise pas l'idée clé de la leçon (« low tide … | engine |
| 137 | mineur | app.js W.tsunami (canvas) | Le canvas n'a pas d'axe vertical gradué : l'échelle ±5 m est implicite, on lit seulement « η (m) ». La ligne … | engine |
| 138 | mineur | content/waves.js, leçons swe, linear, energy, tides (champ src « … | Les résumés des cours 1a à 5 sont absents des documents de référence. La fidélité de ces leçons, par exemple … | rejeté |
| 139 | mineur | Widget isostasie, profil σ–profondeur (app.js plotSVG : x non borné ; … | Avec h = 70 km, ρc = 2600 et ρm = 3450 kg/m³, Δσ_tect = −220 MPa. Or l'axe commence à −150 MPa, et plotSVG ne … | engine |
| 140 | mineur | Widget isostasie (leçon stress) | Le widget trace σh et σv dans le continent, mais ni la contrainte côté manteau ni les forces intégrées Fc et … | engine |
| 141 | mineur | content/continuum.js, leçon stress, note .src | La note annonce « about 880 MPa total horizontal stress at the base ». L'éq. (9) donne σh(h) = ½ρc g h(1 + … | cont |
| 142 | mineur | content/continuum.js, leçon elasticity, section « Plate bending » | ε1 ≈ −y w'' n'a de sens qu'avec y et w orientés vers le bas, comme dans le cours Lecture 8. La leçon ne le … | cont |
| 143 | mineur | content/continuum.js, leçon constitutive, exemple « Mantle stress » | L'exemple calcule τ = 2μ ε̇ en « simple shear », alors que la leçon viscous définit τ = μ ∂v/∂y. Si 10⁻¹⁵ s⁻¹ … | cont |
| 144 | mineur | content/crust.js, leçon friction, section « Stress changes trigger … | ΔCFS = Δτ − μ'Δσn introduit μ' sans le définir. C'est le frottement apparent qui inclut la réponse non … | crust |
| 145 | mineur | content/crust.js, leçon poro, exemple « Delayed subsidence » | Le temps caractéristique est donné comme L²/c = 130 ans pour un aquitard drainé des deux côtés, ce qui … | crust |
| 146 | mineur | content/crust.js, leçon poro, section « Terzaghi consolidation » | La leçon impose la tension positive, mais écrit « Load … with σ0 » puis « pore pressure jumps to γσ0 », sans … | crust |
| 147 | mineur | content/deformation.js, leçon poroelastic, section « Coupled field … | L'équation c∇²m = ∂m/∂t emploie m (variation de masse de fluide par unité de volume) sans le définir. ζ est … | crust |
| 148 | mineur | content/continuum.js, leçon viscous (exercice c10 et champ research) | Les valeurs ne concordent pas d'un endroit à l'autre : - La rhyolite vaut μ = 10⁷ Pa s dans c10, mais « ~10¹⁰ … | cont |
| 149 | mineur | content/crust.js anderson (« Ridge push ~40 MPa ») vs … | Les ordres de grandeur ne concordent pas. 2 MPa « an order of magnitude below » implique ~20 MPa, alors que … | crust |
| 150 | mineur | content/continuum.js, leçon navier, section « Stream function trick » | « The flow penetrates a depth of about one wavelength » est approximatif. Avec (A + By)e^{−ky}, la longueur … | cont |
| 151 | mineur | content/continuum.js, exercice c15 | c15 porte sur l'équation de Stokes mais il est rattaché à lesson:"constitutive". Le lien « Review » renvoie … | cont |
| 152 | mineur | content/continuum.js, exercice c5 | La clé vaut ans:16.9, alors que 2π√(0,9×80/9,8) = 2π × 2,7105 = 17,03 s. Le message « Reference answer: 16.9 … | cont |
| 153 | mineur | content/continuum.js constitutive ; content/crust.js anderson, … | Ces leçons n'ont pas de champ src. Leur rattachement au cours n'est donc pas traçable, contrairement aux … | cont |
| 154 | mineur | content/deformation.js, leçon ratestate, clé | θ0 et v0 ne sont pas définis. Sans θ0 = d_c/v0, la relation τ_ss = σ̄[f0 + (a − b)ln(v/v0)] ne découle pas de … | crust |
| 155 | mineur | content/drill.js d6 (tidal force ~10⁻⁷ g) | La réponse calcule (1/81)(1/60)³ ≈ 6×10⁻⁸ et oublie le facteur 2 de l'accélération de marée sur l'axe … | synth |
| 156 | mineur | app.js renderLesson : bouton « Next » (nx.addEventListener → … | Cliquer sur « Next » marque automatiquement la leçon comme terminée. La progression « lessons read » mesure … | engine |
| 157 | mineur | app.js renderDrill : minuteur fixe de 2 min ; pas de mode examen | La durée est la même pour une question de type « Derive » (dd6, rate-and-state) et une question « Explain » … | engine |
| 158 | mineur | app.js renderDrill → tally() ; state() « Mastered » à 100 % | Le compteur Nailed/Shaky/Missed est cumulatif, global et ne se remet jamais à zéro. « Mastered » exige 100 %, … | engine |
| 159 | mineur | app.js renderHome : légende « S − P ≈ 8 s/km⁻¹ rule » | L'unité est fausse. La règle s'énonce : distance (km) ≈ 8 × (t_S − t_P) (s), puisque 1/(1/3,5 − 1/6) ≈ 8,4 … | engine |
| 160 | mineur | content/foundations.js f1 et content/seismology.js s1 | Les deux QCM testent le même fait (les ondes S ne traversent pas les liquides) au même niveau Recall. Ce … | seis |
| 161 | mineur | Tolérances numériques : 7 exercices à 1 % (c9, c12, w7, i3…) et 50 à … | Pour des exercices étiquetés « Estimate », une tolérance de 3 à 5 % pénalise les approximations légitimes … | engine |
| 162 | mineur | content/drill.js d26 (Research) | La réponse modèle est un gabarit avec un exemple (flexure tidale des plateformes de glace). Elle n'aide pas … | synth |
| 163 | mineur | app.js renderLesson, bouton « Next: … » (nx.addEventListener click) | Cliquer sur « Next » marque la leçon comme terminée sans aucune vérification. La jauge « lessons read » et … | engine |
| 164 | mineur | app.js problemCard, branche oral (12 exercices oraux) | « I covered the key points » compte l'exercice comme « solved » au même titre qu'un calcul vérifié. Les 12 … | engine |
| 165 | mineur | index.html : .sq (18×18 px, écart 5 px), bordures --line | Les carrés de navigation des exercices font 18 px, sous le minimum WCAG 2.5.8 de 24 px (51 cibles de moins de … | ui |
| 166 | mineur | index.html, menu mobile (#menuBtn, #side) | La touche Échap ne ferme pas le tiroir (vérifié : nav-open reste vrai). Le focus n'entre pas dans le menu et … | engine |
| 167 | mineur | app.js problemCard (MC role="radio") | Les choix QCM portent role="radio" mais ne gèrent pas les flèches (testé : ArrowDown ne déplace pas le … | engine |
| 168 | mineur | index.html textarea.notes (font-size .95rem = 15,2 px) | Sur iOS, un champ de moins de 16 px déclenche un zoom automatique au focus, dans le drill et les exercices … | ui |
| 169 | mineur | app.js W.magnitude (#les-source) | La largeur est bridée à W ≤ L sans que le curseur le montre. Avec L = 1 km et le curseur W au maximum (250), … | engine |
| 170 | mineur | app.js W.mogi, résultat « C-band fringes (2.8 cm) » (#les-mogi, … | Le nombre de franges est calculé sur le seul déplacement vertical, sans projection dans la ligne de visée … | engine |
| 171 | mineur | app.js W.cooling (#les-lithcool) | La profondeur 2,5 + 0,35√t donne 7,20 km à 180 Ma sans signaler l'aplatissement observé au-delà de 70 à 80 Ma … | engine |
| 172 | mineur | app.js W.tsunami, résultat « Wave period ~ λ/c (λ≈100 km) » | λ est figée à 100 km : la période (8 min à 4 km de fond) ne dépend pas de la largeur de rupture, alors que … | engine |
| 173 | mineur | content/foundations.js (« GNSS velocities are precise to better than … | La composante verticale n'est pas distinguée. Une solution GNSS journalière a une incertitude de 1 à 2 mm à … | thermal |
| 174 | mineur | app.js renderDrill (setInterval), W.tsunami (requestAnimationFrame, … | Le minuteur et l'animation continuent après un changement de route. Chaque visite de #les-tsunami ajoute un … | engine |
| 175 | mineur | index.html (KaTeX cdnjs, Google Fonts) ; build-pages.sh | KaTeX est chargé sans attribut integrity (SRI). Si cdnjs est coupé, les 34 formules de #les-stress … | ui |
| 176 | mineur | .github/workflows/pages.yml, racine du dépôt | Pérennité : la CI se limite à node --check, sans test de contenu (réponses numériques cohérentes avec les … | tools |
| 177 | mineur | app.js parse()/route() | Une route inconnue (#mod-nope, #les-zzz, #DRILL) affiche l'accueil en silence tout en gardant le hash erroné. … | engine |
| 178 | mineur | index.html @media (max-width:920px) .top-stat{display:none} | Sur téléphone, le compteur « Problems solved x / 147 » disparaît complètement : aucune vue globale de la … | ui |
| 179 | mineur | app.js slider() : <label> contenant <b id=…-v> | Le nom accessible du curseur colle la valeur à l'intitulé sans espace (« Crustal thickness h37 km »). Le … | engine |
| 180 | mineur | content/drill.js, d6 (« Show that the tidal force is about 10⁻⁷ of … | Le calcul omet le facteur 2 de l'accélération de marée sur l'axe Terre-Lune. Le texte écrit GM_M a/R³ et … | synth |
| 181 | mineur | content/synthesis.js, leçon tohoku, section 2 (« lasted about 150 s … | Le texte est incohérent : la durée de rupture vaut 150 s en section 2 mais τ = 100 s dans l'estimation de la … | synth |
| 182 | mineur | content/drill.js, d12 (« How much more energy does an M9 release than … | La réponse mélange énergie et moment : la deuxième phrase (M0 de Tohoku) ne répond pas à la question. Elle ne … | synth |
| 183 | mineur | content/synthesis.js, problems y1–y6 | La synthèse n'a que 6 exercices, dont un seul numérique (y6, avec une tolérance de 0,01 sur un exposant … | synth |
| 184 | mineur | app.js (aucune fonction de recherche, de glossaire ou de fiche) ; 58 … | On ne peut ni chercher une notion (« Mogi », « Maxwell ») ni afficher une fiche de formules, alors que 58 … | engine |
| 185 | mineur | app.js, renderDrill (tally « Nailed · Shaky · Missed ») et stats() … | Les statistiques de progression sont pauvres : pas d'historique dans le temps, pas de « points faibles » ni … | engine |
| 186 | mineur | Ensemble du site (aucune occurrence de « isotope » ni de « geochem ») | Le site n'a aucune passerelle vers la géochimie : datation radiométrique (pourtant naturelle dans la leçon … | thermal |

### Répartition

| Squad | Besoins |
|---|---|
| engine | 50 |
| ui | 9 |
| seis | 24 |
| crust | 25 |
| volc | 14 |
| thermal | 21 |
| cont | 22 |
| synth | 18 |
| tools | 2 |
| rejeté | 2 |
| **Total** | **187** |

### Besoins rejetés

| Index | Raison |
|---|---|
| 72 | Hors périmètre de cette itération : un type d'exercice « code » exige un environnement Python (notebooks, exécution) que le site statique n'offre pas. À reprendre dans une feuille de route dédiée. |
| 138 | Hors périmètre : les résumés des cours 1a à 5 ne sont pas disponibles pour l'équipe. On ne peut pas recouper des numéros d'équation sans la source. |
