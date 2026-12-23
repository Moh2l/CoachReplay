# Tactical Video Analyst — V2 bêta

Application web d'analyse vidéo sportive et de création de clips, optimisée smartphone, tablette et ordinateur.

## Lancer le projet
```bash
npm install
npm run dev
```

## V2 — première tranche technique
- **Replay local** : import d'un fichier vidéo, marquage IN/OUT et export d'un segment WebM via `HTMLVideoElement.captureStream()` et `MediaRecorder` (selon les capacités du navigateur).
- **Direct caméra** : capture caméra/micro, buffer glissant local de 75 secondes, tags d'action avec pré-roll et post-roll, création et export de clips WebM.
- **YouTube** : lecture via l'API IFrame et repères IN/OUT référencés par timecodes. Le média YouTube n'est pas extrait ni téléchargé.
- **Bibliothèque unifiée** : regroupe les clips live, replay et les références YouTube.
- **Responsive** : mise en page ordinateur, tablette et smartphone.

## Limites de cette tranche
- Le direct fonctionne avec une caméra/micro accessibles au navigateur. Les flux réseau RTSP/NDI/HDMI et les cartes d'acquisition nécessitent un adaptateur ou une passerelle compatible.
- Le buffer live assemble des segments WebM de MediaRecorder : les frontières sont approximatives au pas d'enregistrement et dépendent du navigateur.
- L'export de replay dépend de `captureStream()` et `MediaRecorder`, dont la prise en charge varie selon les navigateurs. Le format exporté est WebM.
- YouTube permet les timecodes, pas l'extraction du fichier.
- Bibliothèque et clips restent locaux au navigateur dans cette version : pas encore de compte, base cloud ou partage multi-utilisateur.

## Étapes suivantes
1. Fiabiliser la capture live avec source RTMP/WebRTC et buffer paramétrable.
2. Ajouter le moteur de découpe précis (frame-accurate), format MP4 et traitement serveur optionnel.
3. Ajouter édition de clips, timeline multi-pistes et playlists.
4. Ajouter autosauvegarde, IndexedDB et reprise de session.
5. Ajouter comptes, stockage cloud et partage équipe.
6. Ajouter tests automatisés sur Safari iPadOS, Chrome et Firefox.


## Export MP4 des séquences YouTube (source autorisée)
- Une séquence YouTube conserve son identifiant vidéo et ses timecodes IN/OUT.
- L'utilisateur peut associer une copie vidéo locale qu'il possède ou est autorisé à monter.
- FFmpeg.wasm découpe cette copie selon les timecodes et génère un fichier MP4 H.264/AAC téléchargeable.
- Le traitement se fait dans le navigateur : aucun fichier vidéo n'est envoyé à un serveur par cette fonction.
- Le moteur FFmpeg et son WebAssembly sont chargés à la première exportation depuis un CDN.
- Le fichier source doit être réassocié après rechargement de la page ; les clips et timecodes restent conservés dans le stockage local du navigateur.
- La conversion MP4 peut consommer beaucoup de mémoire. Les longues vidéos et les gros fichiers peuvent échouer sur iPad/Safari ; pour ces cas, un moteur FFmpeg côté serveur ou un traitement par segments sera nécessaire.
- Cette fonction ne télécharge pas la vidéo depuis YouTube et ne contourne pas les restrictions de la plateforme. L'utilisateur doit fournir une copie obtenue légalement.
