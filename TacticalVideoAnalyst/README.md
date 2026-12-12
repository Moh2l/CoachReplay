# Tactical Video Analyst

Application web d'analyse vidéo sportive et de télestration tactique.

## Démarrage
```bash
npm install
npm run dev
```

## Fonctionnalités bêta
- Lecture YouTube via l'API officielle IFrame (vidéos publiques/non répertoriées et Live avec DVR si activé).
- Contrôles de lecture, vitesse, navigation temporelle et plein écran.
- Marqueurs In/Out, séquences classées par thème, lecture en boucle et playlist filtrée.
- Télestration : flèche, tracé libre, joueur, zone polygonale, palette et durée d'affichage.
- Coordonnées normalisées à la taille du lecteur, redessin responsive et Pointer Events tactiles.
- Export/import JSON local.

## Limites connues
- Les vidéos dont l'intégration est désactivée par leur diffuseur ne peuvent pas être lues dans le lecteur embarqué.
- L'accès au direct dépend de la disponibilité du DVR YouTube.
- Les séquences référencent des timecodes ; aucun flux vidéo n'est téléchargé, découpé ou hébergé.
- Le stockage cloud, l'authentification et le partage sécurisé sont prévus en phase 2.
