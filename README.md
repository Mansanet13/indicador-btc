# Indicador de cicle BTC

Web estàtica que calcula en directe un indicador de compra i venda de bitcoin basat en el cicle dels halvings i en el preu dividit per la mitjana de 200 setmanes.

- `index.html`: la pàgina.
- `indicador.js`: el càlcul (finestres, senyals, rellotge del cicle).
- `data/historic.json`: tancaments diaris des del 18/07/2010 (Coin Metrics i CoinGecko). Els dies següents es baixen en directe.

**Dades en viu**, des del navegador de cada visitant:
- Preu: Binance, amb Coinbase i CoinGecko de reserva.
- Altura de bloc: mempool.space, que serveix per a estimar el pròxim halving.

No cal servidor ni manteniment: GitHub Pages la publica gratis.

**Regles:**
- **Venda en trams:** del pic esperat (halving + 530 dies) ± 45 dies, si el preu és ≥ 1,5 vegades la mitjana de 200 setmanes.
- **Compra en trams:** del fons esperat (halving següent − 520 dies) ± 120 dies, si el preu és ≤ 1,3 vegades la mitjana (≤ 1,0: compra forta).
- **Compra forta sempre** que el preu baixe de 0,8 vegades la mitjana.

**Backtest 2012–2026:** 40 vegades el resultat de comprar i mantenir. Des de 2019, calculant les finestres només amb cicles anteriors, 4,2 vegades.

No és assessorament financer.

## Dades de dominància

Cada dia a les 01:17 UTC, l'acció `Update BTC dominance` (`.github/workflows/update-dominance.yml`) demana a CoinGecko la capitalització de BTC i de 18 altcoins grans. Afig la dominància del dia a `data/dominance.json` de la branca `gh-pages`.

## Publicar canvis

La web es publica des de `gh-pages`, que també rep els commits diaris de l'acció. Per a publicar, fusiona `main` dins de `gh-pages` en lloc de sobreescriure-la:

    git fetch origin gh-pages
    git checkout -B deploy origin/gh-pages && git merge main && git push origin deploy:gh-pages
