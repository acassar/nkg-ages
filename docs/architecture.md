# Architecture

Principe : **un élément graphique ne modifie jamais le jeu.** Il envoie une commande au client de
jeu et affiche les vues que celui-ci lui renvoie. Seul le moteur applique les règles.

```
 commandes ↓                                                  ↑ vues
 ┌───────────────────────────────────────────────────────────────────┐
 │ ui/        Vue : panneaux, saisie. Aucune règle de jeu.           │
 │ render/    MapRenderer (WebGL2) : dessine des vues.               │
 │ audio/     Sons synthétisés (WebAudio) : fait entendre des vues.  │
 ├───────────────────────────────────────────────────────────────────┤
 │ client/    GameClient : send(commande), subscribe(vue)            │
 ├───────────────────────────────────────────────────────────────────┤
 │ host/      Worker, horloge temps réel, publication des vues       │
 │ views/     Sélecteurs purs : état → modèles de vue                │
 │ bot/       Joueur automatique : lit l'état, joue par commandes    │
 ├───────────────────────────────────────────────────────────────────┤
 │ engine/    TypeScript pur : état, systèmes, contenu en données    │
 └───────────────────────────────────────────────────────────────────┘
```

## Règles (vérifiées par `pnpm archi` et par un test)

- `engine/` n'importe rien hors de lui-même : ni Vue, ni DOM, ni les autres couches.
- `views/` ne dépend que du moteur. `views/types.ts` est le contrat public des vues.
- `bot/` ne dépend que du moteur et n'agit que par des commandes (`applyCommand`), comme
  l'interface. L'hôte le fait jouer en pilote automatique (mode spectateur, bench) ; la sonde aussi.
  Plusieurs tempéraments (`TEMPERS` : appliqué, prudent, explorateur, guerrier) servent à la sonde.
- `host/` et `client/` ignorent l'interface et le rendu.
- `render/` n'importe que `views/types.ts` : jamais le moteur, l'hôte ni le client.
- `audio/` de même : il ne connaît que `views/types.ts` (les sons à jouer, les alertes).
- `ui/` passe par `client/` (et `views/types.ts`) : jamais le moteur, l'hôte ni les sélecteurs.
- Pas de dépendance circulaire.

## La partie (`engine/game/`)

Les autres dossiers du moteur sont des règles pures (ils ne connaissent pas l'état d'une partie).
`game/` les assemble sur `GameState`, un fichier par domaine. Le reste du code ne passe que par
`game/index.ts`, et `pnpm archi` refuse les cycles entre ces fichiers.

- `state.ts` : les données d'une partie ; `create.ts` : sa création.
- `turn.ts` : pas, mois et saut ; `apply.ts` : aiguillage des commandes vers leur domaine.
- Les gens et leurs biens : `camps.ts`, `larders.ts`, `comfort.ts`, `settlements.ts`.
- Les déplacements : `movement.ts` (chemins, migration), `march.ts` (bandes du joueur), `sight.ts` ; `missions.ts` (groupes détachés d'un campement).
- L'économie : `harvest.ts`, `fields.ts`, `hunting.ts`, `climate.ts`, `bonuses.ts`, `research.ts`.
- Les autres : `peoples.ts`, `relations.ts`, `requests.ts`, `raids.ts`, `epidemics.ts`.
- Le récit : `dilemmas.ts`, `milestones.ts`, `news.ts`, `orientations.ts`, `posture.ts` (posture et étalement), `victory.ts` (voies de réussite, rival et voie disputée), `outlook.ts`.

## Choix

- **Commandes sérialisables** (`engine/commands.ts`) : les mêmes servent à l'interface, aux tests,
  aux futurs robots d'équilibrage et aux sauvegardes rejouables.
- **Déterminisme** : tout l'aléatoire passe par `core/random.ts` (graine). Même graine et mêmes
  commandes donnent la même partie, ce que vérifient les tests de scénario.
- **Sauvegardes** (`engine/save/`) : le monde se régénère depuis la graine, le reste est écrit.
  Tout changement de format augmente `SAVE_VERSION`, ajoute une étape à `migrations.ts` et un
  exemple dans `tests/fixtures/saves` ; les tests le réclament.
- **Monde continu, calcul sur grille** : le moteur raisonne sur une grille invisible
  (512 × 256 par défaut) ; le rendu la déforme et la lisse au pixel pour un monde organique.
- **Mises à jour partielles** : le moteur note les zones modifiées (brouillard, territoire),
  l'hôte n'envoie que ces rectangles, le rendu ne met à jour que ces morceaux de texture.
- **Rendu sans bibliothèque** : un seul shader WebGL2 dessine relief, côtes, courbes de niveau,
  brouillard et frontières. Le contrat `MapRenderer` permet d'en changer (PixiJS, etc.).
- **Dépendances injectées** : le temps (`host/scheduler.ts`) est injecté, l'hôte se teste sans
  attendre ; le client en mémoire remplace le Worker dans les tests.
