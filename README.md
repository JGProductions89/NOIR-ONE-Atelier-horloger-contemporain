# NOIR / ONE — Atelier horloger contemporain

<p align="center">
  <img src="assets/banner.png" alt="NOIR / ONE, atelier horloger contemporain" width="100%">
</p>

Configurateur de montre 3D en temps réel, entièrement en JavaScript vanilla avec [Three.js](https://threejs.org/) : rendu studio HDR, textures procédurales, options de personnalisation et commande de démonstration.

## Aperçu

Le site repose sur trois fichiers seulement, sans build ni dépendance à installer :

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page, import map Three.js 0.160, interface du configurateur |
| `main.js` | Scène 3D, matériaux, textures procédurales, logique du configurateur |
| `styles.css` | Thème sombre, layout responsive, panneau d'options |

## Fonctionnalités

- **Rendu 3D temps réel** : éclairage studio (environnement HDR procédural), tone mapping ACES, ombres douces, bloom léger et antialiasing MSAA 4x.
- **Cadran et verre réalistes** : verre saphir avec transmission physique (IOR 1,77), soleillé, perlage et côtes de Genève générés sur canvas.
- **Personnalisation** : matériaux du boîtier, cadran, aiguilles et bracelet ; vue éclatée, mode rayons X et vues caméra prédéfinies.
- **Détails horlogers** : guichet de date à la date du jour, position 10 h 08, balancier et échappement animés, rotor visible au dos.
- **Panier de démonstration** : récapitulatif de la configuration avec fiche technique (aucun paiement réel).

## Lancer le projet

Aucune installation : ouvrez simplement `index.html`, ou servez le dossier en local pour éviter les restrictions de module sur `file://` :

```bash
npx serve .
# ou
python3 -m http.server 8000
```

puis ouvrez http://localhost:8000.

## Structure du dépôt

```
.
├── index.html          # Page principale
├── main.js             # Scène Three.js et logique du configurateur
├── styles.css          # Styles et responsive
└── assets/
    └── banner.png      # Bannière du README (capture d'écran du site)
```

## Notes techniques

- Three.js 0.160 est chargé via CDN avec import map (aucun `node_modules`).
- Toutes les textures (cadran, cuir, caoutchouc) sont dessinées sur canvas au chargement : le dépôt ne contient aucun asset binaire.
- Pensé mobile : interface compacte sous 850 px et 400 px, navigation clavier avec `focus-visible`.

## Avertissement

Projet de démonstration : la commande affichée est fictive et aucun paiement ni expédition n'est traité.

---

© 2026 JGProductions — Atelier horloger contemporain.
