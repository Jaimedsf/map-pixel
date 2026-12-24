# Map Pixel

Navegação GPS de verdade com cara de videogame. Site instalável no celular, com seis mundos
(Pixel, Quadrinhos, Terra Devastada, Velocidade, Arcade e Cidade Cyber), três copilotos com voz
em português e simulação de rota.

```bash
npm install
npm run dev        # desenvolvimento
npm test           # testes do núcleo e dos estilos
npm run build && npm run test:e2e   # percorre o app em Fortaleza; precisa do Playwright e de internet
```

A localização só funciona em `https://` ou `localhost`. No iPhone: Safari → Compartilhar →
Adicionar à Tela de Início.

## Serviços

| Uso | Serviço | Observação |
| --- | --- | --- |
| Mapa | OpenFreeMap | dados © OpenStreetMap, esquema OpenMapTiles |
| Busca | Nominatim (OpenStreetMap) | até 1 pedido por segundo no total, sem busca a cada letra |
| Rotas e limites | Valhalla (FOSSGIS) | servidor público, uso moderado |

Antes de um lançamento comercial, troque busca e rotas por um plano pago ou servidor próprio
(endereços em `src/services/api.ts`). Fontes: OFL. Ícones Maki: CC0. Ícones de pixel: próprios.

As sugestões ao digitar são montadas no próprio celular com os blocos do mapa em volta
(`src/services/nearby.ts`, cerca de 5 MB na primeira busca). O Nominatim só é chamado ao tocar em Buscar ou
em um endereço com número, para confirmar a posição da casa (`findHouse`).

## Limites conhecidos

Sem CarPlay, trânsito ao vivo ou mapas offline. A navegação para se a tela apagar. O limite de
velocidade só aparece onde o OpenStreetMap tem o dado: siga sempre a sinalização da via.
