# Reçu de donneur — la matière du prototype de shell gnu6.live

Statut : **DONNEUR OBSERVÉ — RÉÉCRIT, NON COPIÉ — PAS UNE AUTORITÉ**

Date de réception : 2026-12-11

Source :
- dépôt : `gnu6-live`, branche `feature/absorb-gnosix-ds`, commit `cf2bc730c26e55bee88678face98aa4e7cf23ac4` (2026-12-11) ;
- fichiers (SHA-256 des octets au commit) :
  - `8e0062bc63cd2aeb94aa2afb867e70d8e91d869eab157a10dd4db5bc828b9fef  public/gnu6/shell/matter/profile.js`
  - `ff5ce2fd94d2e6367ce59f73924f861b5c5760c607afc3a9cdb1f1ac4ecc71a0  public/gnu6/shell/matter/material.js`
  - `c3a517ba804ba8953d6ffb3ec3a2750b19959354961c35317069c27ed50bfe6b  public/gnu6/shell/matter.js`
- licence du donneur : celle du dépôt gnu6-live ; même opérateur.

## Ce qui est repris

- l'échantillonnage par côté (pas 1,5, cinq sondes par échantillon) ;
- la morphologie à disque restreint à une dimension (fermeture par le congé, ouverture par l'arrondi) ;
- l'affectation des boîtes aux côtés (la plus mince gagne) ;
- l'idée d'un seul polygone pour la matière, le clip et le bord.

## Ce qui est changé, et pourquoi

1. **La gate de régularité du donneur était vide.** `checkProfile` régularisait de nouveau avec
   `fillet: 0, round: 0`, ce qui est l'identité : `stable` valait toujours vrai. Ici, la loi
   `UNSTABLE` réapplique les mêmes rayons, et une mutation la fait rougir.
2. **Les coins du donneur pouvaient se croiser.** Son traceur lisait la profondeur du côté voisin en
   un seul point (`r`) ; un chrome proche d'un coin sans le toucher faisait se croiser le contour
   (observé : 80 cadres sur 2 000 tirés au hasard, aucun effondrement du trou). Ici, le trou est un
   champ implicite (les quatre côtés, intersection arrondie des deux plus profonds) et le polygone
   en est une projection par marching squares ; 0 croisement sur les mêmes tirages.
3. **Les poches** (espace libre enfermé par deux chromes près d'un coin) sont nommées au lieu d'être
   confondues avec le trou.
4. Le DOM est retiré : le moteur reçoit des `Aabb`, le consommateur mesure.

## Ce qui n'est pas repris

`slabPath`, `tabbedSlabPath`, les dégradés et la peinture SVG du donneur : ce sont des formes de
produit (barre, onglet) ou du rendu, pas de la scène.
