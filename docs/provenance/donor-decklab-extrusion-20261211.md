# Reçu de donneur — l'extrusion et le ressort du laboratoire decklab

Statut : **DONNEUR OBSERVÉ — RÉÉCRIT, NON COPIÉ — PAS UNE AUTORITÉ**

Date de réception : 2026-12-11

Source : le prototype decklabv3 (dépôt gnosix, worktree de la campagne `campaign/decklab-v2-20261209`).
`extrude.js` et son test ne sont pas encore committés dans le donneur ; l'identité retenue est
donc celle des octets sur disque à la réception :

- `cd7de8942f6061ebb17b2d32ad684059a6bb114ffd31e87f5f4d2149772f9e79  docs/prototypes/decklabv3/src/render/extrude.js` (non committé)
- `ca0396e6c1ead141fe6923ae3c8cc1f130b879229796d76177491dc8ba14aefe  docs/prototypes/decklabv3/tests/extrude.test.js` (non committé)
- `cd3b155c82d856b9fd8a92075a3387ff24e6e7ceddff1f88cfe9943511b17229  docs/prototypes/decklabv3/src/motion/spring.js` (commit `58d9bed7`)

Le ressort du donneur est lui-même un portage du `SpringConfig` de GPUI (Apache-2.0, vendu
dans gnosix : `vendor/gpui-pre-0.3.5/src/spring.rs`). Ici, il est réécrit depuis ses
équations ; les lois de GPUI (composition des propagateurs, déterminant, semigroupe, traînée sur
rampe) sont reprises comme tests, avec une tolérance de 1e-9 au lieu de 2e-4 (f64 contre f32).

## Ce qui est repris

- l'extrusion par clés (deux bords du col, une profondeur), chacune sur son ressort ;
- les trois styles et leur seuil d'étagement (0,6), fermeture à rebours ;
- le découpage du contenu (porté par le bord, ou découvert sur place, jamais sous son pied).

## Ce qui change

1. Les styles prennent des noms descriptifs (`together`, `depthFirst`, `alongFirst`) ; le
   produit garde les siens (« pousse », « tige », « nappe ») et fait la correspondance.
2. Le virage compare le but avant et après, pas seulement la destination : une source qui
   change pendant la fermeture relance l'étagement depuis la position courante.
3. Une extrusion est un contributeur de la matière (`extrusionContributor`) : le moteur de
   matière la dessine, son oracle la vérifie image par image.
4. Les ressorts nommés du donneur restent au produit ; le moteur reçoit trois nombres.
