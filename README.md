# Jlcam

Jlcam est une SPA statique en HTML, CSS et JavaScript pour créer des captures photo et vidéo avec un overlay entièrement configurable.

## Fonctionnalités

- Caméra arrière ou frontale, photo isolée et session vidéo avec photos automatiques à intervalle réglable.
- Composition Canvas : la vidéo enregistrée contient la scène, les animations et les informations sélectionnées.
- Heure et date en temps réel, avec plusieurs formats.
- Géolocalisation GPS, coordonnées décimales ou DMS, suivi GPS et zone centrale avec rayon.
- Carte interactive Leaflet/OpenStreetMap pour placer le centre de la zone.
- Météo Open-Meteo sans clé API, avec mode manuel pour forcer une atmosphère de démonstration.
- Animations Canvas de soleil, lune et phase approximative, étoiles, nuages, pluie, neige, brouillard, vent, éclairs et arc-en-ciel.
- Boussole via les capteurs de l’appareil ou cap manuel.
- Nom, téléphones, email, titre, note et champs libres personnalisés.
- Signature dessinée, import/scanner depuis l’appareil ou une image, initiales ou texte avec police, stockée localement.
- Modèles Minimal, Report, Expedition et Creator, styles d’overlay, positions, accent et taille.
- Sélection avant export : chaque photo et chaque vidéo peut être conservée, refusée ou supprimée.
- Export des éléments sélectionnés et rapport JSON.
- Interface responsive pour mobile, tablette et desktop.

## Utilisation locale

Les APIs caméra et géolocalisation exigent un contexte sécurisé. Utilisez HTTPS en production ou localhost pour les tests.

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Ouvrez ensuite `http://localhost:8080` dans un navigateur compatible.

1. Réglez le profil et la signature si nécessaire.
2. Choisissez les informations à afficher dans l’onglet Overlay.
3. Définissez la zone dans l’onglet Zone ou utilisez le GPS.
4. Activez la caméra.
5. Cliquez sur **Photo** pour une capture isolée, ou sur **Démarrer la session** pour enregistrer une vidéo avec les photos automatiques.
6. Arrêtez la session, cochez les éléments à conserver dans **Sélection**, puis exportez.

Les réglages et le profil sont conservés dans le `localStorage` du navigateur. Les photos et vidéos restent en mémoire jusqu’à leur export ou leur suppression ; elles ne sont pas envoyées à un serveur par Jlcam.

## Ressources externes

- [Open-Meteo](https://open-meteo.com/) pour la météo, sans clé API.
- [Leaflet](https://leafletjs.com/) et [OpenStreetMap](https://www.openstreetmap.org/) pour la carte ; une connexion réseau est nécessaire pour charger la librairie et les tuiles.

## Limites à connaître

- La phase de lune et la position du soleil/lune sont des représentations approximatives, pas des éphémérides astronomiques précises.
- Les APIs météo ne détectent pas de façon fiable un arc-en-ciel : son effet est donc activable manuellement.
- Le format vidéo dépend du navigateur ; WebM est généralement utilisé, avec repli sur les formats pris en charge.
- Si `canvas.captureStream` est indisponible, Jlcam enregistre la vidéo brute sans les animations ni les overlays et l’indique à l’utilisateur.
- Les downloads multiples peuvent être limités par la politique de téléchargement du navigateur.

## Vérifications

```bash
node --check app.js
```

Le projet ne nécessite ni installation de dépendances ni étape de build.
