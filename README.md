# Où part mon argent ?

**[Ouvrir l'application](https://alexinounet.github.io/site-test/)**

Déposez le relevé CSV de votre banque : l'application montre vos dépenses par poste, vos abonnements, les paiements suspects et le solde prévu en fin de mois.

**Tout se passe dans votre navigateur.** Il n'y a ni serveur, ni compte, ni mesure d'audience. La version compilée embarque une politique de sécurité (`connect-src 'none'`) qui interdit à la page toute requête réseau : même un bug ne pourrait pas envoyer vos données.

## Essayer

```bash
npm install
npm run dev
```

Puis ouvrez l'adresse affichée et cliquez sur **Démo**, ou déposez [`examples/releve-exemple.csv`](examples/releve-exemple.csv). Node 22 ou plus récent est recommandé.

| Commande | Rôle |
| --- | --- |
| `npm run dev` | serveur de développement |
| `npm test` | tests unitaires |
| `npm run build` | vérification des types, puis build dans `dist/` |
| `npm run preview` | sert le build localement |

## Ce que fait l'application

- **Import** : glisser-déposer n'importe où dans la page. Un aperçu montre ce qui a été compris avant d'importer, et permet de corriger les colonnes.
- **Aperçu** : le trajet de l'argent, des revenus vers chaque poste, par mois ou sur toute la période.
- **Abonnements** : coût annuel de chacun. Cochez ceux à supprimer, l'économie s'affiche en direct.
- **Alertes** : doublons possibles, hausses de prix, dépenses inhabituelles. Chacune peut être ignorée.
- **Opérations** : recherche, filtres et catégories modifiables. Un changement s'applique à tout le marchand et reste mémorisé ; « Seulement celle-ci » le limite à une opération.
- Mode sombre, mise en page mobile, navigation au clavier, respect de « réduire les animations ».

## Comment ça marche

Toute la logique est dans `src/lib`, sans dépendance à React, et testée à côté (`*.test.ts`).

| Fichier | Rôle |
| --- | --- |
| `csv.ts` | encodage, séparateur, en-tête, colonnes, fusion des relevés |
| `parsers.ts` | montants et dates |
| `categories.ts`, `merchant.ts` | nettoyage des libellés, marchands, règles de catégories |
| `recurring.ts` | séries récurrentes et simulateur |
| `anomalies.ts` | doublons, hausses, dépenses inhabituelles |
| `forecast.ts` | prévision de fin de mois |
| `summary.ts` | totaux par période |
| `demo.ts` | relevé fictif, qui passe par le même import qu'un vrai fichier |

### Import

- **Séparateurs** : point-virgule, virgule, tabulation, barre verticale.
- **Encodages** : UTF-8, UTF-16, Windows-1252.
- **Dates** : `31/12/2025`, `31.12.25`, `2025-12-31`, `20251231`, `12 janv. 2025`. En cas d'ambiguïté, le jour passe avant le mois.
- **Montants** : `1 234,56 €`, `1.234,56`, `1'234.50`, `12,50-`, `(12,50)`. Le séparateur décimal est déduit de la colonne entière.
- **Structures** : montant signé, débit et crédit séparés, colonne de sens, frais, statut, lignes de préambule, fichier sans en-tête.
- **Relevés qui se chevauchent** : les opérations déjà présentes ne sont pas ajoutées deux fois. Deux lignes identiques dans un même relevé sont gardées, car c'est peut-être un vrai doublon.

### Détections

- **Récurrence** : au moins 3 échéances régulières (2 pour un rythme annuel ou semestriel), à montant stable. Deux abonnements chez un même marchand sont séparés par leur prix ; un prix qui change en cours de route reste le même abonnement. Loyer, énergie, santé, assurance et banque sont des « charges fixes », hors simulateur.
- **Doublon** : même marchand et même montant à 3 jours au plus, sauf remboursement ou habitude (le café quotidien).
- **Hausse** : nouveau prix d'au moins 1 % et 0,10 €, confirmé par l'échéance suivante ou constaté sur la dernière.
- **Dépense inhabituelle** : très au-dessus de la médiane du marchand, ou de la catégorie si le marchand est peu connu.
- **Solde de fin de mois** : solde actuel, plus les revenus et échéances attendus, moins les dépenses courantes estimées sur la même fin de mois des six mois précédents. La fourchette va du plus dépensier au plus économe de ces mois. Si le relevé n'a pas de colonne solde, l'application le demande.

### Limites

- Ce sont des règles, pas une certitude : un doublon signalé est à vérifier auprès de votre banque.
- Un abonnement annuel n'est reconnu qu'avec deux ans d'historique.
- Les fichiers Excel, PDF et OFX ne sont pas lus ; choisissez l'export CSV.
- Les données restent dans le `localStorage` de ce navigateur : elles ne suivent pas d'un appareil à l'autre, et vider les données du site les efface.

## Mettre en ligne

`npm run build` produit un site statique dans `dist/`, aux chemins relatifs : il fonctionne chez n'importe quel hébergeur statique, à la racine ou dans un sous-dossier. Vercel et Netlify reconnaissent Vite sans configuration.

Le workflow `.github/workflows/pages.yml` teste, compile et publie le site sur GitHub Pages à chaque push, une fois le dépôt public et la source « GitHub Actions » choisie dans Settings → Pages.
