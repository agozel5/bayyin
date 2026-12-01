# Fiche des stores (App Store et Google Play)

Icônes, bannières et visuels : `python3 scripts/store-assets.py --shots` (serveur local lancé), à partir de `icon-master.svg`.

Captures des stores (8 écrans, à partir de l'app native rendue en web) :
`cd mobile && npx expo export -p web --output-dir dist-web && cd .. && python3 scripts/store-screens.py mobile/dist-web`.
Les produits montrés sont figés dans `fixtures/demo-products.json` ; titres en Inter ExtraBold (`fonts/`, licence SIL OFL).

| Fichier | Usage |
|---|---|
| `icon-1024.png` | App Store (1024 × 1024, sans transparence) |
| `play-icon-512.png` | Google Play (512 × 512) |
| `android-adaptive-foreground.png` | Icône adaptative Android (premier plan ; fond `#14805A`) |
| `splash.png` | Écran de démarrage de l'app native (fond vert, icône, nom) |
| `screenshots/<langue>/N-ios-6.9.jpg` | Captures App Store, iPhone 6,9" (1290 × 2796), 10 écrans dans l'ordre |
| `screenshots/<langue>/N-ios-6.3.jpg` | Mêmes captures pour l'emplacement « iPhone avec Dynamic Island (écran moyen) » (1206 × 2622) |
| `screenshots/<langue>/N-android.jpg` | Captures Google Play (1080 × 1920), 8 écrans (maximum de Google), téléphone Android ; langues : fr, en, ar, tr |
| `play-feature-<langue>.png` | Bannière Google Play, obligatoire (1024 × 500) |
| `social/post-<langue>.jpg` | Publication carrée Instagram, Facebook, LinkedIn (1080 × 1080) |
| `social/story-<langue>.jpg` | Story Instagram, WhatsApp, TikTok (1080 × 1920) |
| `social/header-x-<langue>.jpg` | Bannière de profil X (1500 × 500), fr et en |
| `social/header-linkedin-<langue>.jpg` | Bannière de page LinkedIn (1584 × 396), fr et en |
| `../../public/og.jpg` | Aperçu quand on partage le lien du site (1200 × 630) |
| `../../public/screenshots/*.jpg` | Captures montrées par Android et Chrome à l'installation de la version web |

Les écrans de démarrage de la version web installée sur iPhone sont dans `public/splash/`.

## Textes des fiches

Les textes à coller (nom, sous-titre, texte promotionnel, mots-clés, description courte, nouveautés, description) sont dans `textes-stores.json`, pour les 12 langues de l'app, avec les titres des captures. `desc` va dans App Store Connect (avec le paragraphe Premium) ; `desc_play` va dans Google Play Console (identique : Premium existe aussi sur Android). Ils respectent les limites de caractères d'Apple et de Google.
